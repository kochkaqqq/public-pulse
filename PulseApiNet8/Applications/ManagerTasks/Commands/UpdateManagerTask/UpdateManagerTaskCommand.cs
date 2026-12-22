using Application.ManagerTasks.Queries.GetMyManagerTasks;
using MediatR;
using System;

namespace Application.ManagerTasks.Commands.UpdateManagerTask
{
    public class UpdateManagerTaskCommand : IRequest<ManagerTaskDTO>
    {
        public int ManagerTaskId { get; set; }
        public int AssigneeManagerId { get; set; }
        public DateTime Deadline { get; set; }
        public string? DesiredResult { get; set; }
        public string Text { get; set; } = string.Empty;
        public int CurrentAdminId { get; set; }
        public bool IsSuperAdmin { get; set; }
    }
}
