using Application.Interfaces;
using MediatR;
using Microsoft.EntityFrameworkCore;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

namespace Application.ManagerTasks.Queries.GetMyManagerTasks
{
    public class GetMyManagerTasksQueryHandler : IRequestHandler<GetMyManagerTasksQuery, List<ManagerTaskDTO>>
    {
        private readonly IDbContext _dbContext;

        public GetMyManagerTasksQueryHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<List<ManagerTaskDTO>> Handle(GetMyManagerTasksQuery request, CancellationToken cancellationToken)
        {
            var currentManager = await _dbContext.Managers
                .AsNoTracking()
                .FirstOrDefaultAsync(m => m.AdminId == request.AdminId, cancellationToken);

            var managerId = currentManager?.ManagerId ?? request.AdminId;

            var tasks = await _dbContext.ManagerTasks
                .AsNoTracking()
                .Include(t => t.CreatorManager)
                .Include(t => t.AssigneeManager)
                .Where(t => t.AssigneeManagerId == managerId)
                .ToListAsync(cancellationToken);

            var now = DateTime.Now;

            var active = tasks
                .Where(t => !t.IsCompleted && t.Deadline >= now)
                .OrderBy(t => t.Deadline);

            var overdue = tasks
                .Where(t => !t.IsCompleted && t.Deadline < now)
                .OrderBy(t => t.Deadline);

            var completed = tasks
                .Where(t => t.IsCompleted)
                .OrderByDescending(t => t.CompletedAt ?? t.CreatedAt);

            var sortedTasks = active.Concat(overdue).Concat(completed);

            return sortedTasks.Select(t => new ManagerTaskDTO
            {
                ManagerTaskId = t.ManagerTaskId,
                CreatedAt = t.CreatedAt,
                Deadline = t.Deadline,
                CreatorManagerId = t.CreatorManagerId,
                CreatorManagerName = t.CreatorManager?.Name ?? $"Менеджер #{t.CreatorManagerId}",
                AssigneeManagerId = t.AssigneeManagerId,
                AssigneeManagerName = t.AssigneeManager?.Name ?? $"Менеджер #{t.AssigneeManagerId}",
                DesiredResult = t.DesiredResult,
                Text = t.Text,
                IsCompleted = t.IsCompleted,
                CompletedAt = t.CompletedAt,
            }).ToList();
        }
    }
}
