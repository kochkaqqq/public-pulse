using MediatR;

namespace Application.Objects.Queries.GetClientExperienceStats
{
    public class GetClientExperienceStatsQuery : IRequest<ClientExperienceStatsDTO>
    {
        public int ClientId { get; set; }
        public DateTime? FromDate { get; set; }
        public DateTime? ToDate { get; set; }
    }

    public class ClientExperienceStatsDTO
    {
        public int TotalExperiences { get; set; }
        public int CompletedWorkCount { get; set; }
        public int UncompletedWorkCount { get; set; }
        public int AcceptedTaskCount { get; set; }
        public int UnacceptedTaskCount { get; set; }
        public int GarantCount { get; set; }
        public int RegularCount { get; set; }
        public int ApprovedReportCount { get; set; }
        public int RejectedReportCount { get; set; }
        public int NoReportCount { get; set; }
        public int NotCheckedReportCount { get; set; }
        public double AverageDurationMinutes { get; set; }
        public int UniqueWorkersCount { get; set; }
        public List<ClientExpMonthlyBreakdown> MonthlyBreakdown { get; set; } = new();
        public List<ClientExpReportStateBreakdown> ReportStateBreakdown { get; set; } = new();
    }

    public class ClientExpMonthlyBreakdown
    {
        public int Year { get; set; }
        public int Month { get; set; }
        public int Count { get; set; }
    }

    public class ClientExpReportStateBreakdown
    {
        public string State { get; set; } = string.Empty;
        public int Count { get; set; }
    }
}
