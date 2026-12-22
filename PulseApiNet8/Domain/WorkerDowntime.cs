using System.Text.Json.Serialization;

namespace Domain
{
    public class WorkerDowntime
    {
        public int Id { get; set; }
        public int ExperienceId { get; set; }
        public int WorkerId { get; set; }
        [JsonIgnore]
        public WorkerReportInfo WorkerReportInfo { get; set; } = null!;
        public DateTime TimeStart { get; set; }
        public DateTime? TimeEnd { get; set; }
        public string Reason { get; set; } = string.Empty;
        public string? Comment { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.Now;
    }
}
