using Application.Interfaces;
using Domain.enums;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Workers.Queries.GetWorkerReviewStats
{
    public class GetWorkerReviewStatsHandler : IRequestHandler<GetWorkerReviewStatsQuery, WorkerReviewStatsDTO>
    {
        private readonly IDbContext _dbContext;

        public GetWorkerReviewStatsHandler(IDbContext dbContext) => _dbContext = dbContext;

        public async Task<WorkerReviewStatsDTO> Handle(GetWorkerReviewStatsQuery request, CancellationToken cancellationToken)
        {
            var from = request.FromDate?.Date ?? DateTime.MinValue;
            var query = _dbContext.ReportReviews
                .AsNoTracking()
                .Where(rr => rr.Report.Worker.WorkerId == request.WorkerId
                    && rr.CreatedAt >= from);

            if (request.ToDate?.Date is DateTime to && to < DateTime.MaxValue.Date)
            {
                var endOfPeriod = to.AddDays(1);
                query = query.Where(rr => rr.CreatedAt <= endOfPeriod);
            }

            var reviews = await query.ToListAsync(cancellationToken);

            if (!reviews.Any())
                return new WorkerReviewStatsDTO();

            var monthly = reviews
                .GroupBy(r => new { r.CreatedAt.Year, r.CreatedAt.Month })
                .Select(g => new ReviewMonthlyBreakdown
                {
                    Year = g.Key.Year,
                    Month = g.Key.Month,
                    Count = g.Count()
                })
                .OrderBy(m => m.Year).ThenBy(m => m.Month)
                .ToList();

            return new WorkerReviewStatsDTO
            {
                TotalReviews = reviews.Count,
                ApprovedCount = reviews.Count(r => r.Status == ReportReviewStatus.Approved),
                RevisionCount = reviews.Count(r => r.Status == ReportReviewStatus.Revision),
                MonthlyBreakdown = monthly,
            };
        }
    }
}
