using System.Collections.Generic;

namespace Application.PlannedMaintenances.DTOs
{
    public class ClientPlannedMaintenanceDTO
    {
        public int PlannedMaintenanceId { get; set; }
        public int ClientId { get; set; }
        public int Year { get; set; }
        public List<PlannedMaintenanceItemDTO> Items { get; set; } = new();
    }
}
