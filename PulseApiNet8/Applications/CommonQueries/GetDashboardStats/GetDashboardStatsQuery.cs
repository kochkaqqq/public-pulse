using MediatR;

namespace Application.CommonQueries.GetDashboardStats
{
    public class GetDashboardStatsQuery : IRequest<DashboardDTO> { }

    public class DashboardDTO
    {
        public int TotalClients { get; set; }
        public int TotalWorkers { get; set; }
        public int TotalRequests { get; set; }
        public int TotalExperiences { get; set; }
        public int ExperiencesToday { get; set; }
        public int ExperiencesThisWeek { get; set; }
        public int RequestsWithoutFiles { get; set; }
        public int ExperiencesWithoutWorkers { get; set; }
        public int UncheckedReportsCount { get; set; }
        public int ExperiencesWithoutReport { get; set; }
        public List<MonthlyEntry> RequestsByMonth { get; set; } = new();
        public List<MonthlyEntry> ExperiencesByMonth { get; set; } = new();
        public List<MonthlyEntry> NewClientsByMonth { get; set; } = new();
        public List<StatusBreakdownEntry> RequestStatusBreakdown { get; set; } = new();
        public List<TopWorkerEntry> TopWorkers { get; set; } = new();
        public List<RecentRequestDTO> RecentRequests { get; set; } = new();
        public List<RecentExperienceDTO> RecentExperiences { get; set; } = new();
    }

    public class MonthlyEntry
    {
        public int Year { get; set; }
        public int Month { get; set; }
        public int Count { get; set; }
    }

    public class StatusBreakdownEntry
    {
        public string Status { get; set; } = string.Empty;
        public int Count { get; set; }
    }

    public class TopWorkerEntry
    {
        public int WorkerId { get; set; }
        public string Name { get; set; } = string.Empty;
        public int ExperienceCount { get; set; }
    }

    public class RecentRequestDTO
    {
        public int RequestId { get; set; }
        public DateTime Date { get; set; }
        public string ClientName { get; set; } = string.Empty;
        public string Status { get; set; } = string.Empty;
        public string ReasonRequest { get; set; } = string.Empty;
    }

    public class RecentExperienceDTO
    {
        public int ExperienceId { get; set; }
        public DateTime Date { get; set; }
        public string ClientName { get; set; } = string.Empty;
        public string WorkPlan { get; set; } = string.Empty;
        public string Workers { get; set; } = string.Empty;
    }
}
