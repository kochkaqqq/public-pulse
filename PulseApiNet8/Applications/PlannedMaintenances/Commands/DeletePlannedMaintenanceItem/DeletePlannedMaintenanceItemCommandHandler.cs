using Application.Interfaces;
using MediatR;
using Microsoft.EntityFrameworkCore;
using System.Threading;
using System.Threading.Tasks;

namespace Application.PlannedMaintenances.Commands.DeletePlannedMaintenanceItem
{
    public class DeletePlannedMaintenanceItemCommandHandler : IRequestHandler<DeletePlannedMaintenanceItemCommand, bool>
    {
        private readonly IDbContext _dbContext;

        public DeletePlannedMaintenanceItemCommandHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<bool> Handle(DeletePlannedMaintenanceItemCommand request, CancellationToken cancellationToken)
        {
            var item = await _dbContext.PlannedMaintenanceItems
                .FirstOrDefaultAsync(i => i.PlannedMaintenanceItemId == request.ItemId, cancellationToken);

            if (item == null)
            {
                return false;
            }

            _dbContext.PlannedMaintenanceItems.Remove(item);
            await _dbContext.SaveChangesAsync(cancellationToken);

            return true;
        }
    }
}
