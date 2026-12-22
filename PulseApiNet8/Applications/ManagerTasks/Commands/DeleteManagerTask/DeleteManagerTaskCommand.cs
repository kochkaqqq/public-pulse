using MediatR;

namespace Application.ManagerTasks.Commands.DeleteManagerTask
{
    public class DeleteManagerTaskCommand : IRequest<Unit>
    {
        public int ManagerTaskId { get; set; }
        public int CurrentAdminId { get; set; }
        public bool IsSuperAdmin { get; set; }
    }
}
