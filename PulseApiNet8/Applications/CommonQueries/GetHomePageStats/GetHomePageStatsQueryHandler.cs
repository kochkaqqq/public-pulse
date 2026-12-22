using Application.Interfaces;
using Domain.enums;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.CommonQueries.GetHomePageStats
{
	public class GetHomePageStatsQueryHandler : IRequestHandler<GetHomePageStatsQuery, Dictionary<StatType, int>>
	{
		private readonly IDbContext _dbContext;

		public GetHomePageStatsQueryHandler(IDbContext dbContext)
		{
			_dbContext = dbContext;
		}

		public async Task<Dictionary<StatType, int>> Handle(GetHomePageStatsQuery request, CancellationToken cancellationToken)
		{
			var res = new Dictionary<StatType, int>();

			var reqWithoutDocCount = await _dbContext.Requests.AsNoTracking().Where(r => !r.IsFileAttached).CountAsync(cancellationToken);
			res.Add(StatType.RequestWithoutDocument, reqWithoutDocCount);

			var tomorrowExps = await _dbContext.Experiences.AsNoTracking().Include(e => e.Workers).Where(e => e.Date == DateTime.Now.Date).ToListAsync(cancellationToken);
			var tomorrowExpWithoutWorkersCount = tomorrowExps.Where(r => r.Workers == null || r.Workers.All(w => w.IsArchive)).Count();
			res.Add(StatType.TomorrowExpWithoutWorkers, tomorrowExpWithoutWorkersCount);

			var uncheckedReportsCount = await _dbContext.Experiences.AsNoTracking().Where(e => e.ReportState == ReportState.NotChecked).CountAsync(cancellationToken);
			res.Add(StatType.UncheckedReports, uncheckedReportsCount);

			var expsWithoutReportCount = await _dbContext.Experiences.AsNoTracking().Where(e => e.ReportState == ReportState.None).CountAsync(cancellationToken);
			res.Add(StatType.ExperienceWithoutReport, expsWithoutReportCount);

			return res;
		}
	}
}
