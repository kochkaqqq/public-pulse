using Application.ManagerTasks.Queries.GetMyManagerTasks;
using MediatR;
using System;

namespace Application.ManagerTasks.Commands.CreateManagerTask
{
    public class CreateManagerTaskCommand : IRequest<ManagerTaskDTO>
    {
        public int CreatorAdminId { get; set; }
        public int AssigneeManagerId { get; set; }
        public DateTime Deadline { get; set; }
        public string? DesiredResult { get; set; }
        public string Text { get; set; } = string.Empty;
    }
}
