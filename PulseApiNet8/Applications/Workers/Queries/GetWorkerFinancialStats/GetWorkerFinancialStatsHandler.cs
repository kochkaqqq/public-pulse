using Application.Interfaces;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Workers.Queries.GetWorkerFinancialStats
{
    public class GetWorkerFinancialStatsHandler : IRequestHandler<GetWorkerFinancialStatsQuery, WorkerFinancialStatsDTO>
    {
        private readonly IDbContext _dbContext;

        public GetWorkerFinancialStatsHandler(IDbContext dbContext) => _dbContext = dbContext;

        public async Task<WorkerFinancialStatsDTO> Handle(GetWorkerFinancialStatsQuery request, CancellationToken cancellationToken)
        {
            var worker = await _dbContext.Workers
                .AsNoTracking()
                .FirstOrDefaultAsync(w => w.WorkerId == request.WorkerId, cancellationToken);

            if (worker == null)
                return new WorkerFinancialStatsDTO();

            var from = request.FromDate?.Date ?? DateTime.MinValue;
            var to = request.ToDate?.Date ?? DateTime.MaxValue;

            var workerReportInfosQuery = _dbContext.WorkerReportInfos
                .AsNoTracking()
                .Where(wri => wri.WorkerId == request.WorkerId
                    && wri.TimeStart >= from);

            if (to < DateTime.MaxValue.Date)
            {
                var endOfPeriod = to.AddDays(1);
                workerReportInfosQuery = workerReportInfosQuery
                    .Where(wri => wri.TimeEnd == null || wri.TimeEnd <= endOfPeriod);
            }

            var workerReportInfos = await workerReportInfosQuery.ToListAsync(cancellationToken);

            var totalShifts = workerReportInfos.Count;
            var totalMinutes = workerReportInfos
                .Where(wri => wri.TimeEnd.HasValue)
                .Sum(wri => (int)(wri.TimeEnd!.Value - wri.TimeStart).TotalMinutes);

            var shiftEarnings = totalShifts * worker.ShiftSalary;
            var hourEarnings = totalMinutes / 60.0 * worker.HourSalary;
            var salaryEarned = shiftEarnings + hourEarnings;

            var experiences = await _dbContext.Experiences
                .AsNoTracking()
                .Where(e => e.Workers.Any(w => w.WorkerId == request.WorkerId)
                    && e.Date >= from && e.Date <= to)
                .ToListAsync(cancellationToken);

            var guaranteeCount = experiences.Count(e => e.Garant);
            var regularCount = experiences.Count(e => !e.Garant);

            var monthly = workerReportInfos
                .GroupBy(wri => new { wri.TimeStart.Year, wri.TimeStart.Month })
                .Select(g => new FinancialMonthlyBreakdown
                {
                    Year = g.Key.Year,
                    Month = g.Key.Month,
                    Shifts = g.Count(),
                    WorkedMinutes = g.Where(wri => wri.TimeEnd.HasValue)
                        .Sum(wri => (int)(wri.TimeEnd!.Value - wri.TimeStart).TotalMinutes),
                    Salary = g.Count() * worker.ShiftSalary
                        + g.Where(wri => wri.TimeEnd.HasValue)
                            .Sum(wri => (wri.TimeEnd!.Value - wri.TimeStart).TotalMinutes) / 60.0 * worker.HourSalary
                })
                .OrderBy(m => m.Year).ThenBy(m => m.Month)
                .ToList();

            return new WorkerFinancialStatsDTO
            {
                ShiftSalary = worker.ShiftSalary,
                HourSalary = worker.HourSalary,
                TotalShifts = totalShifts,
                TotalWorkedMinutes = totalMinutes,
                SalaryEarned = Math.Round(salaryEarned, 2),
                GuaranteeVisitCount = guaranteeCount,
                RegularVisitCount = regularCount,
                MonthlyBreakdown = monthly,
            };
        }
    }
}
