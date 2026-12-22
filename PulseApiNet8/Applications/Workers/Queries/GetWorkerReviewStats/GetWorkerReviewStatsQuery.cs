using MediatR;

namespace Application.Workers.Queries.GetWorkerReviewStats
{
    public class GetWorkerReviewStatsQuery : IRequest<WorkerReviewStatsDTO>
    {
        public int WorkerId { get; set; }
        public DateTime? FromDate { get; set; }
        public DateTime? ToDate { get; set; }
    }

    public class WorkerReviewStatsDTO
    {
        public int TotalReviews { get; set; }
        public int ApprovedCount { get; set; }
        public int RevisionCount { get; set; }
        public List<ReviewMonthlyBreakdown> MonthlyBreakdown { get; set; } = new();
    }

    public class ReviewMonthlyBreakdown
    {
        public int Year { get; set; }
        public int Month { get; set; }
        public int Count { get; set; }
    }
}
