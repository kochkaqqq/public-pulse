using System.Text.Json.Serialization;

namespace Domain
{
    public class ExperienceEmailLog
    {
        public int ExperienceEmailLogId { get; set; }

        public int ExperienceId { get; set; }
        [JsonIgnore]
        public Experience? Experience { get; set; }

        public DateTime SentAt { get; set; } = DateTime.Now;

        public int? ManagerId { get; set; }
        public Manager? Manager { get; set; }

        public string RecipientEmail { get; set; } = string.Empty;
        public string? RecipientName { get; set; }
    }
}
