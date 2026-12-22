using System.Text.Json.Serialization;

namespace Domain
{
    public class WorkerReportInfo
    {
        public int ExperienceId { get; set; }
        [JsonIgnore]
        public Experience Experience { get; set; } = null!;
        public int WorkerId { get; set; }
        public Worker Worker { get; set; } = null!;
        public double? Latitude { get; set; }
        public double? Longitude { get; set; }
        public string? Location { get; set; }
        public DateTime TimeStart { get; set; }
        public DateTime? TimeEnd { get; set; }
        public ICollection<WorkerDowntime> Downtimes { get; set; } = new List<WorkerDowntime>();
    }
}
