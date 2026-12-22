using System;

namespace Application.ManagerTasks.Queries.GetMyManagerTasks
{
    public class ManagerTaskDTO
    {
        public int ManagerTaskId { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime Deadline { get; set; }

        public int CreatorManagerId { get; set; }
        public string CreatorManagerName { get; set; } = string.Empty;

        public int AssigneeManagerId { get; set; }
        public string AssigneeManagerName { get; set; } = string.Empty;

        public string? DesiredResult { get; set; }
        public string Text { get; set; } = string.Empty;

        public bool IsCompleted { get; set; }
        public DateTime? CompletedAt { get; set; }
    }
}
