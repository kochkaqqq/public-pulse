using Application.Interfaces;
using Domain.enums;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Workers.Queries.GetWorkerExperienceStats
{
    public class GetWorkerExperienceStatsHandler : IRequestHandler<GetWorkerExperienceStatsQuery, WorkerExperienceStatsDTO>
    {
        private readonly IDbContext _dbContext;

        public GetWorkerExperienceStatsHandler(IDbContext dbContext) => _dbContext = dbContext;

        public async Task<WorkerExperienceStatsDTO> Handle(GetWorkerExperienceStatsQuery request, CancellationToken cancellationToken)
        {
            var from = request.FromDate?.Date ?? DateTime.MinValue;
            var to = request.ToDate?.Date ?? DateTime.MaxValue;

            var experiences = await _dbContext.Experiences
                .AsNoTracking()
                .Where(e => e.Workers.Any(w => w.WorkerId == request.WorkerId)
                    && e.Date >= from && e.Date <= to)
                .ToListAsync(cancellationToken);

            if (!experiences.Any())
                return new WorkerExperienceStatsDTO();

            var total = experiences.Count;
            var completed = experiences.Count(e => e.IsWorkDone);
            var accepted = experiences.Count(e => e.IsTaskAccepted);
            var clean = experiences.Count(e => e.IsWorkPlaceClean);

            var reportStates = experiences
                .GroupBy(e => e.ReportState.ToString())
                .Select(g => new ReportStateBreakdown { State = g.Key, Count = g.Count() })
                .ToList();

            var durations = experiences
                .Where(e => e.TimeStart.HasValue && e.TimeEnd.HasValue)
                .Select(e => (e.TimeEnd!.Value - e.TimeStart!.Value).TotalMinutes)
                .ToList();

            var avgDuration = durations.Any() ? durations.Average() : 0;

            var monthly = experiences
                .GroupBy(e => new { e.Date.Year, e.Date.Month })
                .Select(g => new ExperienceMonthlyBreakdown
                {
                    Year = g.Key.Year,
                    Month = g.Key.Month,
                    Count = g.Count()
                })
                .OrderBy(m => m.Year).ThenBy(m => m.Month)
                .ToList();

            return new WorkerExperienceStatsDTO
            {
                TotalExperiences = total,
                CompletedWorkCount = completed,
                UncompletedWorkCount = total - completed,
                AcceptedTaskCount = accepted,
                UnacceptedTaskCount = total - accepted,
                CleanWorkplaceCount = clean,
                ApprovedReportCount = experiences.Count(e => e.ReportState == ReportState.Approved),
                RejectedReportCount = experiences.Count(e => e.ReportState == ReportState.Rejected),
                NoReportCount = experiences.Count(e => e.ReportState == ReportState.None),
                NotCheckedReportCount = experiences.Count(e => e.ReportState == ReportState.NotChecked),
                AverageDurationMinutes = Math.Round(avgDuration, 1),
                MonthlyBreakdown = monthly,
                ReportStateBreakdown = reportStates,
            };
        }
    }
}
