using MediatR;
using Application.Interfaces;
using Domain;
using Domain.enums;
using Microsoft.EntityFrameworkCore;
using Application.Exceptions;

namespace Application.Requests.Commands.CreateRequestWithExperience
{
    public class CreateRequestWithExperienceCommandHandler : IRequestHandler<CreateRequestWithExperienceCommand, CreateRequestWithExperienceResult>
    {
        private readonly IDbContext _dbContext;

        public CreateRequestWithExperienceCommandHandler(IDbContext dbContext) => _dbContext = dbContext;

        public async Task<CreateRequestWithExperienceResult> Handle(CreateRequestWithExperienceCommand request, CancellationToken cancellationToken)
        {
            var client = await _dbContext.Clients.FirstOrDefaultAsync(c => c.ClientId == request.ClientId, cancellationToken) ??
                throw new NotFoundException(nameof(Client), request.ClientId.ToString());
            var manager = await Application.Accounts.AccountRules.ResolveManagerAsync(_dbContext, request.ManagerId, null, cancellationToken);
            var workers = await Application.Accounts.AccountRules.ResolveWorkersAsync(_dbContext,
                request.WorkersId ?? Enumerable.Empty<int>(), null, cancellationToken);

            await using var transaction = await _dbContext.Database.BeginTransactionAsync(cancellationToken);
            try
            {
                if (request.ParentId != null)
                {
                    var parent = await _dbContext.Requests
                        .Include(r => r.Client)
                        .FirstOrDefaultAsync(r => r.RequestId == request.ParentId.Value, cancellationToken) ??
                        throw new NotFoundException(nameof(Request), request.ParentId.Value.ToString());

                    if (parent.Client.ClientId != client.ClientId)
                    {
                        throw new InvalidOperationException("Клиент дочерней заявки должен совпадать с клиентом родительской заявки.");
                    }
                }

                var requestType = request.RequestType ?? (request.Garant ? RequestType.Guarantee : RequestType.Service);

                var requestEntity = new Request()
                {
                    Client = client,
                    Date = request.Date,
                    ReasonRequest = request.ReasonRequest ?? string.Empty,
                    NecessaryFunds = request.NecessaryFunds ?? string.Empty,
                    Manager = manager,
                    InternalInfo = request.InternalInfo ?? string.Empty,
                    Status = request.Status == Domain.enums.Status.None ? Domain.enums.Status.AtWork : request.Status,
                    WorkResultType = request.WorkResultType,
                    ActFilePath = request.ActFilePath ?? string.Empty,
                    IsFileAttached = false,
                    ParentId = request.ParentId,
                    RequestType = requestType,
                    FinishedAt = request.Status == Domain.enums.Status.Finished ? DateTime.Now : null,
                    Experiencies = new List<Experience>()
                };

                if (request.Document != null)
                {
                    requestEntity.Document = new Document()
                    {
                        Title = request.Document.Title,
                        Extension = request.Document.Extension,
                        FileLink = request.Document.FileLink,
                    };
                }

                if (request.Files != null && request.Files.Count > 0)
                {
                    requestEntity.Files = new List<Document>();
                    foreach (var file in request.Files)
                    {
                        requestEntity.Files.Add(new Document()
                        {
                            Title = file.Title,
                            Extension = file.Extension,
                            FileLink = file.FileLink,
                        });
                    }
                }

                await _dbContext.Requests.AddAsync(requestEntity, cancellationToken);
                await _dbContext.SaveChangesAsync(cancellationToken);

                var garant = requestType == RequestType.Guarantee || request.Garant;
                var experienceEntity = new Experience()
                {
                    Request = requestEntity,
                    Workers = workers,
                    Date = request.ExperienceDate ?? request.Date,
                    Garant = garant,
                    IsSubcontractWork = garant && request.IsSubcontractWork,
                    DoneWork = request.DoneWork ?? string.Empty,
                    UsedMaterials = request.UsedMaterials ?? string.Empty,
                    IsWorkDone = false,
                    RemainWork = string.Empty,
                    IsWorkPlaceClean = false,
                    IsTaskAccepted = false,
                    TimeStart = request.TimeStart,
                    TimeEnd = request.TimeEnd,
                    WorkPlan = request.WorkPlan ?? request.ReasonRequest ?? string.Empty,
                    DifficultyType = request.DifficultyType ?? ExperienceDifficultyType.NoSurcharge,
                    ReportState = Domain.enums.ReportState.None,
                };

                await _dbContext.Experiences.AddAsync(experienceEntity, cancellationToken);
                await _dbContext.SaveChangesAsync(cancellationToken);

                await transaction.CommitAsync(cancellationToken);

                return new CreateRequestWithExperienceResult
                {
                    RequestId = requestEntity.RequestId,
                    ExperienceId = experienceEntity.ExperienceId
                };
            }
            catch
            {
                await transaction.RollbackAsync(cancellationToken);
                throw;
            }
        }
    }
}
