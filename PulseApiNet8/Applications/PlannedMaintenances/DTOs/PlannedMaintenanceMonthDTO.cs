namespace Application.PlannedMaintenances.DTOs
{
    public class PlannedMaintenanceMonthDTO
    {
        public int Month { get; set; }
        public bool HasMaintenance { get; set; }
        public int? ItemId { get; set; }
        public string? WorkDescription { get; set; }
    }
}
