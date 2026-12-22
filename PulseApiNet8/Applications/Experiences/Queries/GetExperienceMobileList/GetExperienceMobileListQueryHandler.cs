using Application.Interfaces;
using Domain.DTO;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Experiences.Queries.GetExperienceMobileList
{
	public class GetExperienceMobileListQueryHandler : IRequestHandler<GetExperienceMobileListQuery, List<ExperienceListElementDTO>>
	{
		private readonly IDbContext _dbContext;

		public GetExperienceMobileListQueryHandler(IDbContext dbContext)
		{
			_dbContext = dbContext;
		}

		public async Task<List<ExperienceListElementDTO>> Handle(GetExperienceMobileListQuery request, CancellationToken cancellationToken)
		{
			var query = _dbContext.Experiences
				.AsNoTracking()
				.Include(e => e.Request)
				.Include(e => e.Request.Client)
				.Include(e => e.Workers)
				.Include(e => e.Report)
				.Include(e => e.WorkerReportInfos)
					.ThenInclude(wri => wri.Downtimes)
				.Where(e => request.Date.Date == e.Date.Date);

			if (request.WorkerId.HasValue)
			{
				query = query.Where(e => e.Workers.Any(w => w.WorkerId == request.WorkerId.Value));
			}

			var targetWorkerId = request.CurrentWorkerId ?? request.WorkerId;

			var experiences = await query.ToListAsync(cancellationToken);

			return experiences.Select(e =>
			{
				Domain.WorkerReportInfo? myInfo = null;
				bool isMyExp = false;
				if (targetWorkerId.HasValue)
				{
					isMyExp = e.Workers.Any(w => w.WorkerId == targetWorkerId.Value);
					myInfo = e.WorkerReportInfos.FirstOrDefault(wri => wri.WorkerId == targetWorkerId.Value);
				}

				var activeDt = myInfo?.Downtimes.FirstOrDefault(d => d.TimeEnd == null);

				return new ExperienceListElementDTO()
				{
					ExperienceId = e.ExperienceId,
					Date = e.Date,
					ClientName = e.Request?.Client?.Name ?? string.Empty,
					ReasonRequest = e.Request?.ReasonRequest ?? string.Empty,
					StartTime = e.TimeStart,
					TimeEnd = e.TimeEnd,
					WorkerList = string.Join(", ", e.Workers.Select(w => w.Name)),
					WorkPlan = e.WorkPlan ?? string.Empty,
					DoneWork = (e.Report == null ? e.DoneWork : e.Report.DoneWork) ?? string.Empty,
					ReportState = e.ReportState,
					UsedMaterials = (e.Report == null ? e.UsedMaterials : e.Report.UsedMaterials) ?? string.Empty,
					IsAnyMediaFiles = e.Report != null && e.Report.MediaFiles.Any(),
					MediaFilesLinks = e.Report != null && e.Report.MediaFiles.Any() ? e.Report.MediaFiles.Select(mf => mf.FileLink) : null,
					ReportId = e.Report?.ReportId,
					MyTimeStart = myInfo?.TimeStart,
					MyTimeEnd = myInfo?.TimeEnd,
					HasActiveDowntime = activeDt != null,
					ActiveDowntimeReason = activeDt?.Reason,
					ActiveDowntimeId = activeDt?.Id,
					IsMyExperience = isMyExp
				};
			}).ToList();
		}
	}
}
