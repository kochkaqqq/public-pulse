using Application.PlannedMaintenances.DTOs;
using MediatR;
using System.Collections.Generic;

namespace Application.PlannedMaintenances.Queries.GetClientPlannedMaintenances
{
    public class GetClientPlannedMaintenancesQuery : IRequest<List<ClientPlannedMaintenanceDTO>>
    {
        public int ClientId { get; set; }
        public int? Year { get; set; }
    }
}
