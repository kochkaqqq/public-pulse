using MediatR;

namespace Application.PlannedMaintenances.Commands.DeletePlannedMaintenanceItem
{
    public class DeletePlannedMaintenanceItemCommand : IRequest<bool>
    {
        public int ItemId { get; set; }
    }
}
