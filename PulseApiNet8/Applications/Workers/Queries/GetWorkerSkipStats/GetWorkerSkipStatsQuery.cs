using MediatR;

namespace Application.Workers.Queries.GetWorkerSkipStats
{
    public class GetWorkerSkipStatsQuery : IRequest<WorkerSkipStatsDTO>
    {
        public int WorkerId { get; set; }
        public DateTime? FromDate { get; set; }
        public DateTime? ToDate { get; set; }
    }

    public class WorkerSkipStatsDTO
    {
        public int TotalSkips { get; set; }
        public int SickCount { get; set; }
        public int VacationCount { get; set; }
        public int PersonalHolidayCount { get; set; }
        public List<SkipMonthlyBreakdown> MonthlyBreakdown { get; set; } = new();
    }

    public class SkipMonthlyBreakdown
    {
        public int Year { get; set; }
        public int Month { get; set; }
        public int Count { get; set; }
        public string Reason { get; set; } = string.Empty;
    }
}
