using Application.Interfaces;
using Domain;
using Domain.enums;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.CommonQueries.GetDashboardStats
{
    public class GetDashboardStatsHandler : IRequestHandler<GetDashboardStatsQuery, DashboardDTO>
    {
        private readonly IDbContext _dbContext;

        public GetDashboardStatsHandler(IDbContext dbContext) => _dbContext = dbContext;

        public async Task<DashboardDTO> Handle(GetDashboardStatsQuery request, CancellationToken cancellationToken)
        {
            var now = DateTime.Now.Date;
            var weekStart = now.AddDays(-(int)now.DayOfWeek);

            var totalClients = await _dbContext.Clients.AsNoTracking().CountAsync(c => !c.IsArchive, cancellationToken);
            var totalWorkers = await _dbContext.Workers.AsNoTracking().CountAsync(w => !w.IsArchive, cancellationToken);
            var totalRequests = await _dbContext.Requests.AsNoTracking().CountAsync(r => !r.IsArchive, cancellationToken);
            var totalExperiences = await _dbContext.Experiences.AsNoTracking().CountAsync(e => !e.IsArchive, cancellationToken);

            var experiencesToday = await _dbContext.Experiences.AsNoTracking().CountAsync(e => e.Date == now && !e.IsArchive, cancellationToken);
            var experiencesThisWeek = await _dbContext.Experiences.AsNoTracking()
                .CountAsync(e => e.Date >= weekStart && e.Date <= now && !e.IsArchive, cancellationToken);

            var reqWithoutFiles = await _dbContext.Requests.AsNoTracking().CountAsync(r => !r.IsFileAttached && !r.IsArchive, cancellationToken);

            var todayExps = await _dbContext.Experiences.AsNoTracking()
                .Include(e => e.Workers)
                .Where(e => e.Date == now && !e.IsArchive)
                .ToListAsync(cancellationToken);
            var expsWithoutWorkers = todayExps.Count(e => e.Workers == null || e.Workers.All(w => w.IsArchive));

            var uncheckedReports = await _dbContext.Experiences.AsNoTracking().CountAsync(e => e.ReportState == ReportState.NotChecked && !e.IsArchive, cancellationToken);
            var expsWithoutReport = await _dbContext.Experiences.AsNoTracking().CountAsync(e => e.ReportState == ReportState.None && !e.IsArchive, cancellationToken);

            var requestsByMonth = await _dbContext.Requests.AsNoTracking()
                .Where(r => !r.IsArchive)
                .GroupBy(r => new { r.Date.Year, r.Date.Month })
                .Select(g => new MonthlyEntry { Year = g.Key.Year, Month = g.Key.Month, Count = g.Count() })
                .OrderByDescending(m => m.Year).ThenByDescending(m => m.Month)
                .Take(12)
                .ToListAsync(cancellationToken);

            var experiencesByMonth = await _dbContext.Experiences.AsNoTracking()
                .Where(e => !e.IsArchive)
                .GroupBy(e => new { e.Date.Year, e.Date.Month })
                .Select(g => new MonthlyEntry { Year = g.Key.Year, Month = g.Key.Month, Count = g.Count() })
                .OrderByDescending(m => m.Year).ThenByDescending(m => m.Month)
                .Take(12)
                .ToListAsync(cancellationToken);

            var newClientsByMonth = await _dbContext.Clients.AsNoTracking()
                .Where(c => !c.IsArchive)
                .GroupBy(c => new { c.CreatedDate.Year, c.CreatedDate.Month })
                .Select(g => new MonthlyEntry { Year = g.Key.Year, Month = g.Key.Month, Count = g.Count() })
                .OrderByDescending(m => m.Year).ThenByDescending(m => m.Month)
                .Take(12)
                .ToListAsync(cancellationToken);

            var requestStatusBreakdown = (await _dbContext.Requests.AsNoTracking()
                .Where(r => !r.IsArchive)
                .ToListAsync(cancellationToken))
                .GroupBy(r => r.Status.ToString())
                .Select(g => new StatusBreakdownEntry { Status = g.Key, Count = g.Count() })
                .ToList();

            var topWorkers = (await _dbContext.Experiences.AsNoTracking()
                .Where(e => !e.IsArchive)
                .Include(e => e.Workers)
                .ToListAsync(cancellationToken))
                .SelectMany(e => e.Workers ?? Enumerable.Empty<Worker>())
                .GroupBy(w => new { w.WorkerId, w.Name })
                .Select(g => new TopWorkerEntry { WorkerId = g.Key.WorkerId, Name = g.Key.Name, ExperienceCount = g.Count() })
                .OrderByDescending(w => w.ExperienceCount)
                .Take(10)
                .ToList();

            var recentRequests = (await _dbContext.Requests.AsNoTracking()
                .Where(r => !r.IsArchive)
                .Include(r => r.Client)
                .OrderByDescending(r => r.Date)
                .Take(5)
                .ToListAsync(cancellationToken))
                .Select(r => new RecentRequestDTO
                {
                    RequestId = r.RequestId,
                    Date = r.Date,
                    ClientName = r.Client.Name,
                    Status = r.Status.ToString(),
                    ReasonRequest = r.ReasonRequest
                })
                .ToList();

            var recentExperiences = await _dbContext.Experiences.AsNoTracking()
                .Where(e => !e.IsArchive)
                .Include(e => e.Request).ThenInclude(r => r.Client)
                .Include(e => e.Workers)
                .OrderByDescending(e => e.Date)
                .Take(5)
                .ToListAsync(cancellationToken);

            var recentExpDtos = recentExperiences.Select(e => new RecentExperienceDTO
            {
                ExperienceId = e.ExperienceId,
                Date = e.Date,
                ClientName = e.Request.Client.Name,
                WorkPlan = e.WorkPlan,
                Workers = string.Join(", ", e.Workers.Select(w => w.Name))
            }).ToList();

            return new DashboardDTO
            {
                TotalClients = totalClients,
                TotalWorkers = totalWorkers,
                TotalRequests = totalRequests,
                TotalExperiences = totalExperiences,
                ExperiencesToday = experiencesToday,
                ExperiencesThisWeek = experiencesThisWeek,
                RequestsWithoutFiles = reqWithoutFiles,
                ExperiencesWithoutWorkers = expsWithoutWorkers,
                UncheckedReportsCount = uncheckedReports,
                ExperiencesWithoutReport = expsWithoutReport,
                RequestsByMonth = requestsByMonth,
                ExperiencesByMonth = experiencesByMonth,
                NewClientsByMonth = newClientsByMonth,
                RequestStatusBreakdown = requestStatusBreakdown,
                TopWorkers = topWorkers,
                RecentRequests = recentRequests,
                RecentExperiences = recentExpDtos,
            };
        }
    }
}
