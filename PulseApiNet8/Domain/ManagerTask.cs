using Domain.Interfaces;
using System.Text.Json.Serialization;

namespace Domain
{
    public class ManagerTask : IArchivable
    {
        public int ManagerTaskId { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.Now;
        public DateTime Deadline { get; set; }

        public int CreatorManagerId { get; set; }
        public Manager? CreatorManager { get; set; }

        public int AssigneeManagerId { get; set; }
        public Manager? AssigneeManager { get; set; }

        public string? DesiredResult { get; set; }
        public string Text { get; set; } = string.Empty;

        public bool IsCompleted { get; set; } = false;
        public DateTime? CompletedAt { get; set; }

        [JsonIgnore]
        public bool IsArchive { get; set; } = false;
    }
}
