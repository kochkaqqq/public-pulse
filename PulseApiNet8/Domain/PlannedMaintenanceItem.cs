using System.Text.Json.Serialization;

namespace Domain
{
    public class PlannedMaintenanceItem
    {
        public int PlannedMaintenanceItemId { get; set; }
        public int PlannedMaintenanceId { get; set; }
        [JsonIgnore]
        public PlannedMaintenance PlannedMaintenance { get; set; } = null!;
        public int Month { get; set; }
        public string WorkDescription { get; set; } = string.Empty;
    }
}
