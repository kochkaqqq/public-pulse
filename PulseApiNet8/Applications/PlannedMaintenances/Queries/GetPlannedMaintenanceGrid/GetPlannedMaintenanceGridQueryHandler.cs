using Application.Interfaces;
using Application.PlannedMaintenances.DTOs;
using MediatR;
using Microsoft.EntityFrameworkCore;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

namespace Application.PlannedMaintenances.Queries.GetPlannedMaintenanceGrid
{
    public class GetPlannedMaintenanceGridQueryHandler : IRequestHandler<GetPlannedMaintenanceGridQuery, List<ClientMaintenanceGridDTO>>
    {
        private readonly IDbContext _dbContext;

        public GetPlannedMaintenanceGridQueryHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<List<ClientMaintenanceGridDTO>> Handle(GetPlannedMaintenanceGridQuery request, CancellationToken cancellationToken)
        {
            var year = request.Year <= 0 ? DateTime.Now.Year : request.Year;

            var clientsQuery = _dbContext.Clients
                .AsNoTracking()
                .Where(c => !c.IsArchive);

            if (!string.IsNullOrWhiteSpace(request.Search))
            {
                var search = request.Search.Trim().ToLower();
                clientsQuery = clientsQuery.Where(c => c.Name.ToLower().Contains(search));
            }

            if (!request.ShowWithoutMaintenance)
            {
                clientsQuery = clientsQuery.Where(c => _dbContext.PlannedMaintenances
                    .Any(pm => pm.ClientId == c.ClientId && pm.Year == year && pm.Items.Any()));
            }

            var clients = await clientsQuery
                .OrderBy(c => c.Name)
                .Select(c => new
                {
                    c.ClientId,
                    c.Name,
                    c.Address
                })
                .ToListAsync(cancellationToken);

            var clientIds = clients.Select(c => c.ClientId).ToList();

            var maintenances = await _dbContext.PlannedMaintenances
                .AsNoTracking()
                .Include(pm => pm.Items)
                .Where(pm => pm.Year == year && clientIds.Contains(pm.ClientId))
                .ToListAsync(cancellationToken);

            var maintenanceMap = maintenances.ToDictionary(pm => pm.ClientId);

            var result = new List<ClientMaintenanceGridDTO>();

            foreach (var client in clients)
            {
                var months = new List<PlannedMaintenanceMonthDTO>();
                maintenanceMap.TryGetValue(client.ClientId, out var pm);

                for (int m = 1; m <= 12; m++)
                {
                    var item = pm?.Items.FirstOrDefault(i => i.Month == m);
                    months.Add(new PlannedMaintenanceMonthDTO
                    {
                        Month = m,
                        HasMaintenance = item != null,
                        ItemId = item?.PlannedMaintenanceItemId,
                        WorkDescription = item?.WorkDescription
                    });
                }

                result.Add(new ClientMaintenanceGridDTO
                {
                    ClientId = client.ClientId,
                    ClientName = client.Name,
                    ClientAddress = client.Address,
                    Year = year,
                    Months = months
                });
            }

            return result;
        }
    }
}
