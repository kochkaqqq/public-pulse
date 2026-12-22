using Application.ManagerTasks.Queries.GetMyManagerTasks;
using MediatR;

namespace Application.ManagerTasks.Commands.ToggleCompleteManagerTask
{
    public class ToggleCompleteManagerTaskCommand : IRequest<ManagerTaskDTO>
    {
        public int ManagerTaskId { get; set; }
        public bool? IsCompleted { get; set; }
    }
}
