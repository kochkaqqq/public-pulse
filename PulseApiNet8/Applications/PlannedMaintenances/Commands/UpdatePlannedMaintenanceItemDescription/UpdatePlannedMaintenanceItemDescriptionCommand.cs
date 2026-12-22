using Application.PlannedMaintenances.DTOs;
using MediatR;

namespace Application.PlannedMaintenances.Commands.UpdatePlannedMaintenanceItemDescription
{
    public class UpdatePlannedMaintenanceItemDescriptionCommand : IRequest<PlannedMaintenanceItemDTO>
    {
        public int ItemId { get; set; }
        public string WorkDescription { get; set; } = string.Empty;
    }
}
