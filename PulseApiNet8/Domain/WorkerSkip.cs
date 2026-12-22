using Domain.enums;

namespace Domain
{
    public class WorkerSkip
    {
        public int WorkerId { get; set; }
        public Worker Worker { get; set; } = null!;
        public DateTime DateTime { get; set; }
        public WorkerSkipReason SkipReason { get; set; }
    }
}
