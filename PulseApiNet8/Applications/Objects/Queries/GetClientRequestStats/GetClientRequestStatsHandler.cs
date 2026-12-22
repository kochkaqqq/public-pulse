using Application.Interfaces;
using Domain.enums;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Objects.Queries.GetClientRequestStats
{
    public class GetClientRequestStatsHandler : IRequestHandler<GetClientRequestStatsQuery, ClientRequestStatsDTO>
    {
        private readonly IDbContext _dbContext;

        public GetClientRequestStatsHandler(IDbContext dbContext) => _dbContext = dbContext;

        public async Task<ClientRequestStatsDTO> Handle(GetClientRequestStatsQuery request, CancellationToken cancellationToken)
        {
            var from = request.FromDate?.Date ?? DateTime.MinValue;
            var to = request.ToDate?.Date ?? DateTime.MaxValue;

            var requests = await _dbContext.Requests
                .AsNoTracking()
                .Where(r => r.Client.ClientId == request.ClientId
                    && r.Date >= from && r.Date <= to)
                .ToListAsync(cancellationToken);

            if (!requests.Any())
                return new ClientRequestStatsDTO();

            var total = requests.Count;

            var monthly = requests
                .GroupBy(r => new { r.Date.Year, r.Date.Month })
                .Select(g => new ClientReqMonthlyBreakdown
                {
                    Year = g.Key.Year,
                    Month = g.Key.Month,
                    Count = g.Count()
                })
                .OrderBy(m => m.Year).ThenBy(m => m.Month)
                .ToList();

            var statuses = requests
                .GroupBy(r => r.Status.ToString())
                .Select(g => new ClientReqStatusBreakdown { Status = g.Key, Count = g.Count() })
                .ToList();

            return new ClientRequestStatsDTO
            {
                TotalRequests = total,
                FinishedCount = requests.Count(r => r.Status == Status.Finished),
                PostponedCount = requests.Count(r => r.Status == Status.Postponed),
                AtWorkCount = requests.Count(r => r.Status == Status.AtWork),
                NoneCount = requests.Count(r => r.Status == Status.None),
                ActResultCount = requests.Count(r => r.WorkResultType == DoneWorkActType.Act),
                ProductionResultCount = requests.Count(r => r.WorkResultType == DoneWorkActType.Production),
                WithFileCount = requests.Count(r => r.IsFileAttached),
                WithoutFileCount = requests.Count(r => !r.IsFileAttached),
                MonthlyBreakdown = monthly,
                StatusBreakdown = statuses,
            };
        }
    }
}
