using Application.Exceptions;
using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.WorkerSkips.Commands.UpdateWorkerSkip
{
	public class UpdateWorkerSkipCommandHandle : IRequestHandler<UpdateWorkerSkipCommand>
	{
		private readonly IDbContext _dbContext;

		public UpdateWorkerSkipCommandHandle(IDbContext dbContext)
		{
			_dbContext = dbContext;
		}

		public async Task Handle(UpdateWorkerSkipCommand request, CancellationToken cancellationToken)
		{
			var entity = await _dbContext.WorkerSkips.FirstOrDefaultAsync(ws => ws.WorkerId == request.WorkerId && ws.DateTime.Date == request.DateTime.Date, cancellationToken);

			if (entity == null)
			{
				throw new NotFoundException(nameof(WorkerSkip), $"{request.WorkerId}---{request.DateTime:dd-MM-yyyy}");
			}

			entity.SkipReason = request.Reason;

			await _dbContext.SaveChangesAsync(cancellationToken);
		}
	}
}
