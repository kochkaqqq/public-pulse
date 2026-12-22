using Application.Exceptions;
using Application.Interfaces;
using Application.ManagerTasks.Queries.GetMyManagerTasks;
using MediatR;
using Microsoft.EntityFrameworkCore;
using System.Threading;
using System.Threading.Tasks;

namespace Application.ManagerTasks.Commands.UpdateManagerTask
{
    public class UpdateManagerTaskCommandHandler : IRequestHandler<UpdateManagerTaskCommand, ManagerTaskDTO>
    {
        private readonly IDbContext _dbContext;

        public UpdateManagerTaskCommandHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<ManagerTaskDTO> Handle(UpdateManagerTaskCommand request, CancellationToken cancellationToken)
        {
            var task = await _dbContext.ManagerTasks
                .Include(t => t.CreatorManager)
                .Include(t => t.AssigneeManager)
                .FirstOrDefaultAsync(t => t.ManagerTaskId == request.ManagerTaskId, cancellationToken);

            if (task == null)
            {
                throw new NotFoundException("ManagerTask", request.ManagerTaskId.ToString());
            }

            if (!request.IsSuperAdmin)
            {
                var currentManager = await _dbContext.Managers
                    .FirstOrDefaultAsync(m => !m.IsArchive && m.AdminId == request.CurrentAdminId, cancellationToken);
                var currentManagerId = currentManager?.ManagerId ?? request.CurrentAdminId;

                if (task.CreatorManagerId != currentManagerId)
                {
                    throw new NoAccessException("Редактировать задачу может только её создатель или главный менеджер.");
                }
            }

            var assignee = await Application.Accounts.AccountRules.ResolveManagerAsync(_dbContext,
                request.AssigneeManagerId, task.AssigneeManagerId, cancellationToken);

            task.AssigneeManagerId = request.AssigneeManagerId;
            task.Deadline = request.Deadline;
            task.DesiredResult = request.DesiredResult;
            task.Text = request.Text;

            await _dbContext.SaveChangesAsync(cancellationToken);

            return new ManagerTaskDTO
            {
                ManagerTaskId = task.ManagerTaskId,
                CreatedAt = task.CreatedAt,
                Deadline = task.Deadline,
                CreatorManagerId = task.CreatorManagerId,
                CreatorManagerName = task.CreatorManager?.Name ?? $"Менеджер #{task.CreatorManagerId}",
                AssigneeManagerId = task.AssigneeManagerId,
                AssigneeManagerName = task.AssigneeManager?.Name ?? $"Менеджер #{task.AssigneeManagerId}",
                DesiredResult = task.DesiredResult,
                Text = task.Text,
                IsCompleted = task.IsCompleted,
                CompletedAt = task.CompletedAt,
            };
        }
    }
}
