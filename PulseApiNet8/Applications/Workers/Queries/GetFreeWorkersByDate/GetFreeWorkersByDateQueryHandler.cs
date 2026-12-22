using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Workers.Queries.GetFreeWorkersByDate
{
	public class GetFreeWorkersByDateQueryHandler : IRequestHandler<GetFreeWorkersByDateQuery, List<Worker>>
	{
		private readonly IDbContext _dbContext;

		public GetFreeWorkersByDateQueryHandler(IDbContext dbContext)
		{
			_dbContext = dbContext;
		}

		public async Task<List<Worker>> Handle(GetFreeWorkersByDateQuery request, CancellationToken cancellationToken)
		{
			var freeWorkers = await _dbContext.Workers.Where(w => !w.IsArchive).AsNoTracking().ToListAsync();

			await _dbContext.Experiences
				.Include(e => e.Workers)
				.AsNoTracking()
				.Where(e => e.Date.Date == request.Date)
				.ForEachAsync(e =>
				{
					foreach (var worker in e.Workers)
						freeWorkers = freeWorkers.Where(w => w.WorkerId != worker.WorkerId).ToList();
				});

			var workersSkip = await _dbContext.WorkerSkips.Where(ws => ws.DateTime.Date == request.Date.Date).ToListAsync(cancellationToken);

			foreach (var ws in workersSkip)
			{
				var worker = freeWorkers.FirstOrDefault(w => w.WorkerId == ws.WorkerId);
				if (worker != null)
					freeWorkers.Remove(worker);
			}

			return freeWorkers;
		}
	}
}
