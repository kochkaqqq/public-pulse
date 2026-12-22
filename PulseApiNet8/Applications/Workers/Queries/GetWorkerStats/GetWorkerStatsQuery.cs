using MediatR;

namespace Application.Workers.Queries.GetWorkerStats
{
    public class GetWorkerStatsQuery : IRequest<WorkerStatsDTO>
    {
        public int WorkerId { get; set; }
    }

    public class WorkerStatsDTO
    {
        public int ExperienceCount { get; set; }
        public int RequestCount { get; set; }
        public int ClientCount { get; set; }
    }
}
