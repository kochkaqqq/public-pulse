using MediatR;

namespace Application.Objects.Queries.GetClientRequestStats
{
    public class GetClientRequestStatsQuery : IRequest<ClientRequestStatsDTO>
    {
        public int ClientId { get; set; }
        public DateTime? FromDate { get; set; }
        public DateTime? ToDate { get; set; }
    }

    public class ClientRequestStatsDTO
    {
        public int TotalRequests { get; set; }
        public int FinishedCount { get; set; }
        public int PostponedCount { get; set; }
        public int AtWorkCount { get; set; }
        public int NoneCount { get; set; }
        public int ActResultCount { get; set; }
        public int ProductionResultCount { get; set; }
        public int WithFileCount { get; set; }
        public int WithoutFileCount { get; set; }
        public List<ClientReqMonthlyBreakdown> MonthlyBreakdown { get; set; } = new();
        public List<ClientReqStatusBreakdown> StatusBreakdown { get; set; } = new();
    }

    public class ClientReqMonthlyBreakdown
    {
        public int Year { get; set; }
        public int Month { get; set; }
        public int Count { get; set; }
    }

    public class ClientReqStatusBreakdown
    {
        public string Status { get; set; } = string.Empty;
        public int Count { get; set; }
    }
}
