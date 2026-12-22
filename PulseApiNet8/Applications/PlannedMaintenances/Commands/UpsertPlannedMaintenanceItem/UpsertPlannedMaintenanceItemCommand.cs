using Application.PlannedMaintenances.DTOs;
using MediatR;

namespace Application.PlannedMaintenances.Commands.UpsertPlannedMaintenanceItem
{
    public class UpsertPlannedMaintenanceItemCommand : IRequest<PlannedMaintenanceItemDTO>
    {
        public int ClientId { get; set; }
        public int Year { get; set; }
        public int Month { get; set; }
        public string WorkDescription { get; set; } = string.Empty;
    }
}
