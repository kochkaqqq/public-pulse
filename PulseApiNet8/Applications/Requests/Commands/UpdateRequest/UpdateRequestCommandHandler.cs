using MediatR;
using Application.Interfaces;
using Application.Exceptions;
using Domain;
using Domain.enums;
using Microsoft.EntityFrameworkCore;
using Application.Converters;

namespace Application.Requests.Commands.UpdateRequest
{
    public class UpdateRequestCommandHandler : IRequestHandler<UpdateRequestCommand, Request>
    {
        private readonly IDbContext _dbContext;

        public UpdateRequestCommandHandler(IDbContext dbContext) => _dbContext = dbContext;

        public async Task<Request> Handle(UpdateRequestCommand request, CancellationToken cancellationToken)
        {
            var entity = await _dbContext.Requests
                .Include(req => req.Client)
                .Include(req => req.Manager)
				.Include(req => req.Document)
				.Include(req => req.Files)
                .Include(req => req.Attachments)
                .FirstOrDefaultAsync(req => req.RequestId == request.Id, cancellationToken) ?? 
                throw new NotFoundException(nameof(Request), request.Id.ToString());

            // 5) If request is closed by accounting act, lock against all edits except attaching the Act document
            if (entity.IsFileAttached)
            {
                if (request.IsFileAttached == false)
                {
                    throw new InvalidOperationException("Нельзя отменить закрытие заявки актом бухгалтерии.");
                }

                bool hasRestrictedChanges =
                    (request.Date != null && request.Date.Value.Date != entity.Date.Date) ||
                    (!string.IsNullOrEmpty(request.ReasonRequest) && request.ReasonRequest != entity.ReasonRequest) ||
                    (!string.IsNullOrEmpty(request.NecessaryFunds) && request.NecessaryFunds != entity.NecessaryFunds) ||
                    (request.ManagerId != null && request.ManagerId != entity.Manager?.ManagerId) ||
                    (!string.IsNullOrEmpty(request.InternalInfo) && request.InternalInfo != entity.InternalInfo) ||
                    (request.Status != null && request.Status.Value != entity.Status) ||
                    (request.WorkResultType != null && request.WorkResultType.Value != entity.WorkResultType) ||
                    (!string.IsNullOrEmpty(request.ActFilePath) && request.ActFilePath != entity.ActFilePath) ||
                    (request.RequestType != null && request.RequestType.Value != entity.RequestType) ||
                    (request.ParentId != null && request.ParentId != entity.ParentId);

                if (hasRestrictedChanges)
                {
                    throw new InvalidOperationException("Заявка закрыта актом бухгалтерии и доступна только для чтения (за исключением прикрепления акта).");
                }

                // Allow updating Act document only
                if (request.Document != null)
                {
                    var document = new Document()
                    {
                        Title = request.Document.Title,
                        Extension = request.Document.Extension,
                        FileLink = request.Document.FileLink,
                    };

                    await _dbContext.Documents.AddAsync(document, cancellationToken);
                    entity.Document = document;
                }

                await _dbContext.SaveChangesAsync(cancellationToken);
                return entity;
            }

            // 1) Parent Request hierarchy validation
            if (request.ParentId != null && request.ParentId != entity.ParentId)
            {
                var parent = await _dbContext.Requests
                    .Include(r => r.Client)
                    .FirstOrDefaultAsync(r => r.RequestId == request.ParentId.Value, cancellationToken) ??
                    throw new NotFoundException(nameof(Request), request.ParentId.Value.ToString());

                if (parent.Client.ClientId != entity.Client.ClientId)
                {
                    throw new InvalidOperationException("Клиент дочерней заявки должен совпадать с клиентом родительской заявки.");
                }

                entity.ParentId = request.ParentId;
            }

            // 4) Warranty validation: cannot set RequestType = Guarantee if there are non-warranty experiences
            if (request.RequestType != null)
            {
                if (request.RequestType.Value == RequestType.Guarantee && entity.RequestType != RequestType.Guarantee)
                {
                    var hasNonWarrantyExperiences = await _dbContext.Experiences
                        .Where(e => e.Request.RequestId == entity.RequestId && !e.IsArchive)
                        .AnyAsync(e => !e.Garant, cancellationToken);

                    if (hasNonWarrantyExperiences)
                    {
                        throw new InvalidOperationException("Нельзя установить признак «Гарантия» для заявки, так как у неё есть негарантийные выезды.");
                    }
                }
                entity.RequestType = request.RequestType.Value;
            }

            if (request.Date != null)
                entity.Date = request.Date.Value;

            if (!string.IsNullOrEmpty(request.ReasonRequest))
                entity.ReasonRequest = request.ReasonRequest;

            if (!string.IsNullOrEmpty(request.NecessaryFunds))
                entity.NecessaryFunds = request.NecessaryFunds;

            if (request.ManagerId != null)
            {
                var manager = await Application.Accounts.AccountRules.ResolveManagerAsync(_dbContext, request.ManagerId.Value, entity.Manager?.ManagerId, cancellationToken);

                entity.Manager = manager;
            }

            if (!string.IsNullOrEmpty(request.InternalInfo))
                entity.InternalInfo = request.InternalInfo;

            // 2) Track FinishedAt timestamp on status change
            if (request.Status != null)
            {
                if (request.Status.Value == Status.Finished && entity.Status != Status.Finished)
                {
                    entity.FinishedAt = DateTime.Now;
                }
                else if (request.Status.Value != Status.Finished && entity.Status == Status.Finished)
                {
                    entity.FinishedAt = null;
                }

                entity.Status = request.Status.Value;
            }

            if (request.WorkResultType != null)
                entity.WorkResultType = request.WorkResultType.Value;

            if (!string.IsNullOrEmpty(request.ActFilePath))
                entity.ActFilePath = request.ActFilePath;

            // 2) Track ClosedByActAt timestamp when closing by act
			if (request.IsFileAttached != null)
			{
				if (request.IsFileAttached.Value && !entity.IsFileAttached)
				{
					var effectiveType = request.RequestType ?? entity.RequestType;
					if (effectiveType == RequestType.Production)
					{
						throw new InvalidOperationException("Заявку с типом «Производство» нельзя закрыть актом.");
					}

					var effectiveStatus = request.Status ?? entity.Status;
					if (effectiveStatus != Status.Finished)
					{
						throw new InvalidOperationException("Нельзя закрыть заявку актом бухгалтерии, если статус заявки не «Завершён».");
					}

					var hasUnsignedAdditionalWorks = await _dbContext.Experiences
						.Where(e => e.Request.RequestId == entity.RequestId && !e.IsArchive)
						.AnyAsync(e => e.AdditionalWork != null && !e.AdditionalWork.IsSignedByHead, cancellationToken);

					if (hasUnsignedAdditionalWorks)
					{
						throw new InvalidOperationException("Невозможно закрыть заявку актом: у заявки есть выезды с неподписанными дополнительными работами.");
					}

                    entity.ClosedByActAt = DateTime.Now;
				}
				entity.IsFileAttached = request.IsFileAttached.Value;
			}

            if (request.Document != null)
            {
                var document = new Document()
                {
                    Title = request.Document.Title,
                    Extension = request.Document.Extension,
                    FileLink = request.Document.FileLink,
                };

				await _dbContext.Documents.AddAsync(document, cancellationToken);
				entity.Document = document;
			}

            await _dbContext.SaveChangesAsync(cancellationToken);

            return entity;
        }
    }
}
