using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.WorkerSkips.Queries.GetListByDay
{
	public class GetListByDayQueryHandler : IRequestHandler<GetListByDayQuery, List<WorkerSkip>>
	{
		private readonly IDbContext _dbContext;

		public GetListByDayQueryHandler(IDbContext dbContext)
		{
			_dbContext = dbContext;
		}

		public async Task<List<WorkerSkip>> Handle(GetListByDayQuery request, CancellationToken cancellationToken)
		{
			return await _dbContext.WorkerSkips
				.Include(ws => ws.Worker)
				.Where(ws => ws.DateTime.Date == request.DateTime.Date)
				.ToListAsync(cancellationToken);
		}
	}
}
