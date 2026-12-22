using Application.Interfaces;
using Application.PlannedMaintenances.DTOs;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;
using System;
using System.Threading;
using System.Threading.Tasks;

namespace Application.PlannedMaintenances.Commands.UpsertPlannedMaintenanceItem
{
    public class UpsertPlannedMaintenanceItemCommandHandler : IRequestHandler<UpsertPlannedMaintenanceItemCommand, PlannedMaintenanceItemDTO>
    {
        private readonly IDbContext _dbContext;

        public UpsertPlannedMaintenanceItemCommandHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<PlannedMaintenanceItemDTO> Handle(UpsertPlannedMaintenanceItemCommand request, CancellationToken cancellationToken)
        {
            if (request.Month < 1 || request.Month > 12)
            {
                throw new ArgumentException("Номер месяца должен быть от 1 до 12.");
            }

            var client = await _dbContext.Clients
                .FirstOrDefaultAsync(c => c.ClientId == request.ClientId, cancellationToken);

            if (client == null)
            {
                throw new ArgumentException($"Клиент с ID {request.ClientId} не найден.");
            }

            var maintenance = await _dbContext.PlannedMaintenances
                .Include(pm => pm.Items)
                .FirstOrDefaultAsync(pm => pm.ClientId == request.ClientId && pm.Year == request.Year, cancellationToken);

            if (maintenance == null)
            {
                maintenance = new PlannedMaintenance
                {
                    ClientId = request.ClientId,
                    Year = request.Year,
                };
                await _dbContext.PlannedMaintenances.AddAsync(maintenance, cancellationToken);
                await _dbContext.SaveChangesAsync(cancellationToken);
            }

            var item = maintenance.Items.Find(i => i.Month == request.Month);

            if (item != null)
            {
                item.WorkDescription = request.WorkDescription.Trim();
            }
            else
            {
                item = new PlannedMaintenanceItem
                {
                    PlannedMaintenanceId = maintenance.PlannedMaintenanceId,
                    Month = request.Month,
                    WorkDescription = request.WorkDescription.Trim(),
                };
                maintenance.Items.Add(item);
                await _dbContext.PlannedMaintenanceItems.AddAsync(item, cancellationToken);
            }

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
