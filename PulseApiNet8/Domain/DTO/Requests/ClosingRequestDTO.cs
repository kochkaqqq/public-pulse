using System;

namespace Domain.DTO.Requests
{
    public class ClosingRequestDTO
    {
        public int RequestId { get; set; }
        public DateTime Date { get; set; }
        public int ClientId { get; set; }
        public string ClientName { get; set; } = string.Empty;
        public string ReasonRequest { get; set; } = string.Empty;
        public int ManagerId { get; set; }
        public string ManagerName { get; set; } = string.Empty;
        public DateTime? FinishedAt { get; set; }
        public int DaysSinceFinished { get; set; }
        public bool IsOverdue { get; set; }
        public bool HasAdditionalWorks { get; set; }
        public enums.RequestType RequestType { get; set; }
        public int? ParentId { get; set; }
    }
}
