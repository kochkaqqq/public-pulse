using Application.Exceptions;
using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Reports.Queries.GetReportByExperience
{
	public class GetReportByExperienceQueryHandler : IRequestHandler<GetReportByExperienceQuery, Report?>
	{
		private readonly IDbContext _dbContext;

		public GetReportByExperienceQueryHandler(IDbContext dbContext)
		{
			_dbContext = dbContext;
		}

		public async Task<Report?> Handle(GetReportByExperienceQuery request, CancellationToken cancellationToken)
		{
			var query = _dbContext.Reports.AsQueryable();
            if (request.IncludeArchive) query = query.IgnoreQueryFilters();
            var report = await query
				.AsNoTrackingWithIdentityResolution()
				.Include(r => r.Experience).ThenInclude(e => e.WorkerReportInfos).ThenInclude(wri => wri.Worker)
				.Include(r => r.Experience).ThenInclude(e => e.WorkerReportInfos).ThenInclude(wri => wri.Downtimes)
				.Include(r => r.MediaFiles)
				.Include(r => r.ReportReview)
				.Include(r => r.Experience).ThenInclude(e => e.CheckList).ThenInclude(c => c.Items)
				.FirstOrDefaultAsync(r => r.ExperienceId == request.ExperienceId, cancellationToken);

			return report;
		}
	}
}
