using Application.Interfaces;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Application.Exceptions;
using Domain;

namespace Application.Requests.Commands.RemoveRequestFile
{
	public class RemoveRequestFileCommandHandler : IRequestHandler<RemoveRequestFileCommand, Unit>
	{
		private readonly IDbContext _dbContext;

		public RemoveRequestFileCommandHandler(IDbContext dbContext)
		{
			_dbContext = dbContext;
		}

		public async Task<Unit> Handle(RemoveRequestFileCommand request, CancellationToken cancellationToken)
		{
			var req = await _dbContext.Requests.Include(r => r.Files).Include(r => r.Attachments).FirstOrDefaultAsync(r => r.RequestId == request.RequestId, cancellationToken)
				?? throw new NotFoundException(nameof(Request), request.RequestId.ToString());

			var files = request.IsAttachment ? req.Attachments : req.Files;
			var file = files?.FirstOrDefault(f => f.DocumentId == request.DocumentId)
				?? throw new NotFoundException(nameof(Document), request.DocumentId.ToString());

			files!.Remove(file);

			await _dbContext.SaveChangesAsync(cancellationToken);

			return Unit.Value;
		}
	}
}
