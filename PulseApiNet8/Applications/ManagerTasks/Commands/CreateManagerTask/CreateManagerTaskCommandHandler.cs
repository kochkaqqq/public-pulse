using Application.Exceptions;
using Application.Interfaces;
using Application.ManagerTasks.Queries.GetMyManagerTasks;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;
using System;
using System.Threading;
using System.Threading.Tasks;

namespace Application.ManagerTasks.Commands.CreateManagerTask
{
    public class CreateManagerTaskCommandHandler : IRequestHandler<CreateManagerTaskCommand, ManagerTaskDTO>
    {
        private readonly IDbContext _dbContext;

        public CreateManagerTaskCommandHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<ManagerTaskDTO> Handle(CreateManagerTaskCommand request, CancellationToken cancellationToken)
        {
            var creatorManager = await _dbContext.Managers
                .FirstOrDefaultAsync(m => !m.IsArchive && m.AdminId == request.CreatorAdminId, cancellationToken);

            var creatorManagerId = creatorManager?.ManagerId ?? request.CreatorAdminId;

            var assignee = await Application.Accounts.AccountRules.ResolveManagerAsync(_dbContext,
                request.AssigneeManagerId, null, cancellationToken);

            var task = new ManagerTask
            {
                CreatedAt = DateTime.Now,
                Deadline = request.Deadline,
                CreatorManagerId = creatorManagerId,
                AssigneeManagerId = request.AssigneeManagerId,
                DesiredResult = request.DesiredResult,
                Text = request.Text,
                IsCompleted = false,
                CompletedAt = null,
                IsArchive = false,
            };

            await _dbContext.ManagerTasks.AddAsync(task, cancellationToken);
            await _dbContext.SaveChangesAsync(cancellationToken);

            var created = await _dbContext.ManagerTasks
                .Include(t => t.CreatorManager)
                .Include(t => t.AssigneeManager)
                .FirstAsync(t => t.ManagerTaskId == task.ManagerTaskId, cancellationToken);

            return new ManagerTaskDTO
            {
                ManagerTaskId = created.ManagerTaskId,
                CreatedAt = created.CreatedAt,
                Deadline = created.Deadline,
                CreatorManagerId = created.CreatorManagerId,
                CreatorManagerName = created.CreatorManager?.Name ?? $"Менеджер #{created.CreatorManagerId}",
                AssigneeManagerId = created.AssigneeManagerId,
                AssigneeManagerName = created.AssigneeManager?.Name ?? $"Менеджер #{created.AssigneeManagerId}",
                DesiredResult = created.DesiredResult,
                Text = created.Text,
                IsCompleted = created.IsCompleted,
                CompletedAt = created.CompletedAt,
            };
        }
    }
}
