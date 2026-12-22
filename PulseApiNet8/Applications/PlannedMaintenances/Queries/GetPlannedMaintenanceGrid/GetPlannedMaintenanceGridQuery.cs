using Application.PlannedMaintenances.DTOs;
using MediatR;
using System.Collections.Generic;

namespace Application.PlannedMaintenances.Queries.GetPlannedMaintenanceGrid
{
    public class GetPlannedMaintenanceGridQuery : IRequest<List<ClientMaintenanceGridDTO>>
    {
        public int Year { get; set; }
        public string? Search { get; set; }
        public bool ShowWithoutMaintenance { get; set; } = false;
    }
}
