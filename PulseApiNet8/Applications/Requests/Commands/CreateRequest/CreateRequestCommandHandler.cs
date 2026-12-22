using MediatR;
using Application.Interfaces;
using Domain;
using Domain.enums;
using Microsoft.EntityFrameworkCore;
using Application.Exceptions;
using Application.Converters;

namespace Application.Requests.Commands.CreateRequest
{
    public class CreateRequestCommandHandler : IRequestHandler<CreateRequestCommand, Request>
    {
        private readonly IDbContext _dbContext;

        public CreateRequestCommandHandler(IDbContext dbContext) => _dbContext = dbContext;

        public async Task<Request> Handle(CreateRequestCommand request, CancellationToken cancellationToken)
        {
            var client = await _dbContext.Clients.FirstOrDefaultAsync(c => c.ClientId == request.ClientId) ?? 
                throw new NotFoundException(nameof(Client), request.ClientId.ToString());
            var manager = await Application.Accounts.AccountRules.ResolveManagerAsync(_dbContext, request.ManagerId, null, cancellationToken);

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

            var entity = new Request()
            {
                Client = client,
                Date = request.Date,
                ReasonRequest = request.ReasonRequest ?? string.Empty,
                NecessaryFunds = request.NecessaryFunds ?? string.Empty,
                Manager = manager,
                InternalInfo = request.InternalInfo ?? string.Empty,
                Status = request.Status != Domain.enums.Status.None ? request.Status : Domain.enums.Status.AtWork,
                WorkResultType = request.WorkResultType,
                ActFilePath = request.ActFilePath ?? string.Empty,
				IsFileAttached = false,
                ParentId = request.ParentId,
                RequestType = request.RequestType ?? RequestType.Service,
                FinishedAt = request.Status == Domain.enums.Status.Finished ? DateTime.Now : null,
                Experiencies = new List<Experience>()
            };

			if (request.Document != null)
			{
				var fileAct = new Document()
				{
					Title = request.Document.Title,
					Extension = request.Document.Extension,
					FileLink = request.Document.FileLink,
				};
				entity.Document = fileAct;
			}

			if (request.Files != null && request.Files.Count > 0)
			{
				entity.Files = new List<Document>();
				foreach (var file in request.Files)
				{
					var fileAct = new Document()
					{
						Title = file.Title,
						Extension = file.Extension,
						FileLink = file.FileLink,
					};
					entity.Files.Add(fileAct);
				}
			}

            await _dbContext.Requests.AddAsync(entity, cancellationToken);
            await _dbContext.SaveChangesAsync(cancellationToken);

            return entity;
        }
    }
}
