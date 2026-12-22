using Application.Exceptions;
using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.WorkerSkips.Commands.DeleteWorkerSkip
{
	public class DeleteWorkerSkipCommandHandler : IRequestHandler<DeleteWorkerSkipCommand>
	{
		private readonly IDbContext _dbContext;

		public DeleteWorkerSkipCommandHandler(IDbContext dbContext)
		{
			_dbContext = dbContext;
		}

		public async Task Handle(DeleteWorkerSkipCommand request, CancellationToken cancellationToken)
		{
			var entity = await _dbContext.WorkerSkips.FirstOrDefaultAsync(ws => ws.WorkerId == request.WorkerId && ws.DateTime.Date == request.DateTime.Date, cancellationToken);

			if (entity == null)
			{
				throw new NotFoundException(nameof(WorkerSkip), $"{request.WorkerId}---{request.DateTime:dd-MM-yyyy}");
			}

			_dbContext.WorkerSkips.Remove(entity);
			await _dbContext.SaveChangesAsync(cancellationToken);
		}
	}
}
