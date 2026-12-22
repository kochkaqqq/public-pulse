using Application.Interfaces;
using Domain.enums;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Workers.Queries.GetWorkerSkipStats
{
    public class GetWorkerSkipStatsHandler : IRequestHandler<GetWorkerSkipStatsQuery, WorkerSkipStatsDTO>
    {
        private readonly IDbContext _dbContext;

        public GetWorkerSkipStatsHandler(IDbContext dbContext) => _dbContext = dbContext;

        public async Task<WorkerSkipStatsDTO> Handle(GetWorkerSkipStatsQuery request, CancellationToken cancellationToken)
        {
            var from = request.FromDate?.Date ?? DateTime.MinValue;
            var query = _dbContext.WorkerSkips
                .AsNoTracking()
                .Where(ws => ws.WorkerId == request.WorkerId
                    && ws.DateTime >= from);

            if (request.ToDate?.Date is DateTime to && to < DateTime.MaxValue.Date)
            {
                var endOfPeriod = to.AddDays(1);
                query = query.Where(ws => ws.DateTime <= endOfPeriod);
            }

            var skips = await query.ToListAsync(cancellationToken);

            if (!skips.Any())
                return new WorkerSkipStatsDTO();

            return new WorkerSkipStatsDTO
            {
                TotalSkips = skips.Count,
                SickCount = skips.Count(s => s.SkipReason == WorkerSkipReason.Sick),
                VacationCount = skips.Count(s => s.SkipReason == WorkerSkipReason.Vacation),
                PersonalHolidayCount = skips.Count(s => s.SkipReason == WorkerSkipReason.PersonalHoliday),
                MonthlyBreakdown = skips
                    .GroupBy(s => new { s.DateTime.Year, s.DateTime.Month, s.SkipReason })
                    .Select(g => new SkipMonthlyBreakdown
                    {
                        Year = g.Key.Year,
                        Month = g.Key.Month,
                        Count = g.Count(),
                        Reason = g.Key.SkipReason.ToString()
                    })
                    .OrderBy(m => m.Year).ThenBy(m => m.Month)
                    .ToList(),
            };
        }
    }
}
