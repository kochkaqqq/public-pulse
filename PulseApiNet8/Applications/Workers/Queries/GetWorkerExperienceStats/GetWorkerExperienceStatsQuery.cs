using MediatR;

namespace Application.Workers.Queries.GetWorkerExperienceStats
{
    public class GetWorkerExperienceStatsQuery : IRequest<WorkerExperienceStatsDTO>
    {
        public int WorkerId { get; set; }
        public DateTime? FromDate { get; set; }
        public DateTime? ToDate { get; set; }
    }

    public class WorkerExperienceStatsDTO
    {
        public int TotalExperiences { get; set; }
        public int CompletedWorkCount { get; set; }
        public int UncompletedWorkCount { get; set; }
        public int AcceptedTaskCount { get; set; }
        public int UnacceptedTaskCount { get; set; }
        public int CleanWorkplaceCount { get; set; }
        public int ApprovedReportCount { get; set; }
        public int RejectedReportCount { get; set; }
        public int NoReportCount { get; set; }
        public int NotCheckedReportCount { get; set; }
        public double AverageDurationMinutes { get; set; }
        public List<ExperienceMonthlyBreakdown> MonthlyBreakdown { get; set; } = new();
        public List<ReportStateBreakdown> ReportStateBreakdown { get; set; } = new();
    }

    public class ExperienceMonthlyBreakdown
    {
        public int Year { get; set; }
        public int Month { get; set; }
        public int Count { get; set; }
    }

    public class ReportStateBreakdown
    {
        public string State { get; set; } = string.Empty;
        public int Count { get; set; }
    }
}
