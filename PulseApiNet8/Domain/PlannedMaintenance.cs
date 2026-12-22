using System.Text.Json.Serialization;

namespace Domain
{
    public class PlannedMaintenance
    {
        public int PlannedMaintenanceId { get; set; }
        public int ClientId { get; set; }
        [JsonIgnore]
        public Client Client { get; set; } = null!;
        public int Year { get; set; }
        public List<PlannedMaintenanceItem> Items { get; set; } = new();
    }
}
