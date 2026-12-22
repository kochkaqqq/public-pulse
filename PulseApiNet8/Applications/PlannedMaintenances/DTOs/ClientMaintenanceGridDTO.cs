using System.Collections.Generic;

namespace Application.PlannedMaintenances.DTOs
{
    public class ClientMaintenanceGridDTO
    {
        public int ClientId { get; set; }
        public string ClientName { get; set; } = string.Empty;
        public string? ClientAddress { get; set; }
        public int Year { get; set; }
        public List<PlannedMaintenanceMonthDTO> Months { get; set; } = new();
    }
}
