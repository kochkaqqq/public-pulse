namespace Application.PlannedMaintenances.DTOs
{
    public class PlannedMaintenanceItemDTO
    {
        public int PlannedMaintenanceItemId { get; set; }
        public int PlannedMaintenanceId { get; set; }
        public int Month { get; set; }
        public string WorkDescription { get; set; } = string.Empty;
    }
}
