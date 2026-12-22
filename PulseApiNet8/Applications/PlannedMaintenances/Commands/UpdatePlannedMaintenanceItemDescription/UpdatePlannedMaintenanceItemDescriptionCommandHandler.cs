using Application.Interfaces;
using Application.PlannedMaintenances.DTOs;
using MediatR;
using Microsoft.EntityFrameworkCore;
using System;
using System.Threading;
using System.Threading.Tasks;

namespace Application.PlannedMaintenances.Commands.UpdatePlannedMaintenanceItemDescription
{
    public class UpdatePlannedMaintenanceItemDescriptionCommandHandler : IRequestHandler<UpdatePlannedMaintenanceItemDescriptionCommand, PlannedMaintenanceItemDTO>
    {
        private readonly IDbContext _dbContext;

        public UpdatePlannedMaintenanceItemDescriptionCommandHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<PlannedMaintenanceItemDTO> Handle(UpdatePlannedMaintenanceItemDescriptionCommand request, CancellationToken cancellationToken)
        {
            var item = await _dbContext.PlannedMaintenanceItems
                .FirstOrDefaultAsync(i => i.PlannedMaintenanceItemId == request.ItemId, cancellationToken);

            if (item == null)
            {
                throw new ArgumentException($"Запись планового обслуживания с ID {request.ItemId} не найдена.");
            }

            item.WorkDescription = request.WorkDescription.Trim();
            await _dbContext.SaveChangesAsync(cancellationToken);

            return new PlannedMaintenanceItemDTO
            {
                PlannedMaintenanceItemId = item.PlannedMaintenanceItemId,
                PlannedMaintenanceId = item.PlannedMaintenanceId,
                Month = item.Month,
                WorkDescription = item.WorkDescription,
            };
        }
    }
}
