using Application.Exceptions;
using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.WorkerSkips.Commands.CreateWorkerSkip
{
	public class CreateWorkerSkipCommandHandler : IRequestHandler<CreateWorkerSkipCommand>
	{
		private readonly IDbContext _dbContext;

		public CreateWorkerSkipCommandHandler(IDbContext dbContext)
		{
			_dbContext = dbContext;
		}

		public async Task Handle(CreateWorkerSkipCommand request, CancellationToken cancellationToken)
		{
			var dbWorker = await _dbContext.Workers.Where(w => !w.IsArchive).FirstOrDefaultAsync(w => w.WorkerId == request.WorkerId, cancellationToken);

			if (dbWorker == null)
			{
				throw new NotFoundException(nameof(Worker), request.WorkerId.ToString());
			}

			var dbWorkerSkip = await _dbContext.WorkerSkips.FirstOrDefaultAsync(ws => ws.WorkerId == request.WorkerId && ws.DateTime.Date == request.Date, cancellationToken);

			if (dbWorkerSkip != null)
			{
				dbWorkerSkip.SkipReason = request.WorkerSkipReason;
				await _dbContext.SaveChangesAsync(cancellationToken);
				return;
			}

			var entity = new WorkerSkip
			{
				WorkerId = request.WorkerId,
				Worker = dbWorker,
				DateTime = request.Date,
				SkipReason = request.WorkerSkipReason
			};

			await _dbContext.WorkerSkips.AddAsync(entity, cancellationToken);

			await _dbContext.SaveChangesAsync(cancellationToken);
		}
	}
}
