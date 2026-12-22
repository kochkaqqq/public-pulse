using Application.Interfaces;
using Application.PlannedMaintenances.DTOs;
using MediatR;
using Microsoft.EntityFrameworkCore;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

namespace Application.PlannedMaintenances.Queries.GetClientPlannedMaintenances
{
    public class GetClientPlannedMaintenancesQueryHandler : IRequestHandler<GetClientPlannedMaintenancesQuery, List<ClientPlannedMaintenanceDTO>>
    {
        private readonly IDbContext _dbContext;

        public GetClientPlannedMaintenancesQueryHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<List<ClientPlannedMaintenanceDTO>> Handle(GetClientPlannedMaintenancesQuery request, CancellationToken cancellationToken)
        {
            var query = _dbContext.PlannedMaintenances
                .AsNoTracking()
                .Include(pm => pm.Items)
                .Where(pm => pm.ClientId == request.ClientId);

            if (request.Year.HasValue)
            {
                query = query.Where(pm => pm.Year == request.Year.Value);
            }

            var list = await query
                .OrderByDescending(pm => pm.Year)
                .ToListAsync(cancellationToken);

            return list.Select(pm => new ClientPlannedMaintenanceDTO
            {
                PlannedMaintenanceId = pm.PlannedMaintenanceId,
                ClientId = pm.ClientId,
                Year = pm.Year,
                Items = pm.Items
                    .OrderBy(i => i.Month)
                    .Select(i => new PlannedMaintenanceItemDTO
                    {
                        PlannedMaintenanceItemId = i.PlannedMaintenanceItemId,
                        PlannedMaintenanceId = i.PlannedMaintenanceId,
                        Month = i.Month,
                        WorkDescription = i.WorkDescription
                    })
                    .ToList()
            }).ToList();
        }
    }
}
