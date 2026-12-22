using Application.Exceptions;
using Application.Interfaces;
using Application.ManagerTasks.Queries.GetMyManagerTasks;
using MediatR;
using Microsoft.EntityFrameworkCore;
using System;
using System.Threading;
using System.Threading.Tasks;

namespace Application.ManagerTasks.Commands.ToggleCompleteManagerTask
{
    public class ToggleCompleteManagerTaskCommandHandler : IRequestHandler<ToggleCompleteManagerTaskCommand, ManagerTaskDTO>
    {
        private readonly IDbContext _dbContext;

        public ToggleCompleteManagerTaskCommandHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<ManagerTaskDTO> Handle(ToggleCompleteManagerTaskCommand request, CancellationToken cancellationToken)
        {
            var task = await _dbContext.ManagerTasks
                .Include(t => t.CreatorManager)
                .Include(t => t.AssigneeManager)
                .FirstOrDefaultAsync(t => t.ManagerTaskId == request.ManagerTaskId, cancellationToken);

            if (task == null)
            {
                throw new NotFoundException("ManagerTask", request.ManagerTaskId.ToString());
            }

            var nextCompleted = request.IsCompleted.HasValue ? request.IsCompleted.Value : !task.IsCompleted;
            task.IsCompleted = nextCompleted;
            task.CompletedAt = nextCompleted ? DateTime.Now : null;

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
