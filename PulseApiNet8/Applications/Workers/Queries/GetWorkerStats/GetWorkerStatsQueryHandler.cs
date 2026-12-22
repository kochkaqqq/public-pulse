using Application.Interfaces;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Workers.Queries.GetWorkerStats
{
    public class GetWorkerStatsQueryHandler : IRequestHandler<GetWorkerStatsQuery, WorkerStatsDTO>
    {
        private readonly IDbContext _dbContext;

        public GetWorkerStatsQueryHandler(IDbContext dbContext) => _dbContext = dbContext;

        public async Task<WorkerStatsDTO> Handle(GetWorkerStatsQuery request, CancellationToken cancellationToken)
        {
            var experienceCount = await _dbContext.Experiences
                .AsNoTracking()
                .CountAsync(e => e.Workers.Any(w => w.WorkerId == request.WorkerId), cancellationToken);

            var requestCount = await _dbContext.Requests
                .AsNoTracking()
                .CountAsync(r => r.Experiencies.Any(e => e.Workers.Any(w => w.WorkerId == request.WorkerId)), cancellationToken);

            var clientCount = await _dbContext.Clients
                .AsNoTracking()
                .CountAsync(c => c.Requests.Any(r => r.Experiencies.Any(e => e.Workers.Any(w => w.WorkerId == request.WorkerId))), cancellationToken);

            return new WorkerStatsDTO
            {
                ExperienceCount = experienceCount,
                RequestCount = requestCount,
                ClientCount = clientCount,
            };
        }
    }
}
