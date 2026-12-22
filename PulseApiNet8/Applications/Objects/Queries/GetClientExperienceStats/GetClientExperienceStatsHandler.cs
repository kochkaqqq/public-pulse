using Application.Interfaces;
using Domain.enums;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Objects.Queries.GetClientExperienceStats
{
    public class GetClientExperienceStatsHandler : IRequestHandler<GetClientExperienceStatsQuery, ClientExperienceStatsDTO>
    {
        private readonly IDbContext _dbContext;

        public GetClientExperienceStatsHandler(IDbContext dbContext) => _dbContext = dbContext;

        public async Task<ClientExperienceStatsDTO> Handle(GetClientExperienceStatsQuery request, CancellationToken cancellationToken)
        {
            var from = request.FromDate?.Date ?? DateTime.MinValue;
            var to = request.ToDate?.Date ?? DateTime.MaxValue;

            var experiences = await _dbContext.Experiences
                .AsNoTracking()
                .Where(e => e.Request.Client.ClientId == request.ClientId
                    && e.Date >= from && e.Date <= to)
                .Include(e => e.Workers)
                .ToListAsync(cancellationToken);

            if (!experiences.Any())
                return new ClientExperienceStatsDTO();

            var total = experiences.Count;
            var completed = experiences.Count(e => e.IsWorkDone);
            var accepted = experiences.Count(e => e.IsTaskAccepted);

            var uniqueWorkerIds = experiences
                .SelectMany(e => e.Workers.Select(w => w.WorkerId))
                .Distinct()
                .Count();

            var durations = experiences
                .Where(e => e.TimeStart.HasValue && e.TimeEnd.HasValue)
                .Select(e => (e.TimeEnd!.Value - e.TimeStart!.Value).TotalMinutes)
                .ToList();

            var avgDuration = durations.Any() ? durations.Average() : 0;

            var monthly = experiences
                .GroupBy(e => new { e.Date.Year, e.Date.Month })
                .Select(g => new ClientExpMonthlyBreakdown
                {
                    Year = g.Key.Year,
                    Month = g.Key.Month,
                    Count = g.Count()
                })
                .OrderBy(m => m.Year).ThenBy(m => m.Month)
                .ToList();

            var reportStates = experiences
                .GroupBy(e => e.ReportState.ToString())
                .Select(g => new ClientExpReportStateBreakdown { State = g.Key, Count = g.Count() })
                .ToList();

            return new ClientExperienceStatsDTO
            {
                TotalExperiences = total,
                CompletedWorkCount = completed,
                UncompletedWorkCount = total - completed,
                AcceptedTaskCount = accepted,
                UnacceptedTaskCount = total - accepted,
                GarantCount = experiences.Count(e => e.Garant),
                RegularCount = experiences.Count(e => !e.Garant),
                ApprovedReportCount = experiences.Count(e => e.ReportState == ReportState.Approved),
                RejectedReportCount = experiences.Count(e => e.ReportState == ReportState.Rejected),
                NoReportCount = experiences.Count(e => e.ReportState == ReportState.None),
                NotCheckedReportCount = experiences.Count(e => e.ReportState == ReportState.NotChecked),
                AverageDurationMinutes = Math.Round(avgDuration, 1),
                UniqueWorkersCount = uniqueWorkerIds,
                MonthlyBreakdown = monthly,
                ReportStateBreakdown = reportStates,
            };
        }
    }
}
