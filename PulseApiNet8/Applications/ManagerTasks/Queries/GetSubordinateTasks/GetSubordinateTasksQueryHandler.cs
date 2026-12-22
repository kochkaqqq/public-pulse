using Application.Interfaces;
using Application.ManagerTasks.Queries.GetMyManagerTasks;
using MediatR;
using Microsoft.EntityFrameworkCore;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

namespace Application.ManagerTasks.Queries.GetSubordinateTasks
{
    public class GetSubordinateTasksQueryHandler : IRequestHandler<GetSubordinateTasksQuery, List<ManagerTaskDTO>>
    {
        private readonly IDbContext _dbContext;

        public GetSubordinateTasksQueryHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<List<ManagerTaskDTO>> Handle(GetSubordinateTasksQuery request, CancellationToken cancellationToken)
        {
            var query = _dbContext.ManagerTasks
                .AsNoTracking()
                .Include(t => t.CreatorManager)
                .Include(t => t.AssigneeManager)
                .AsQueryable();

            if (request.AssigneeManagerId.HasValue)
            {
                query = query.Where(t => t.AssigneeManagerId == request.AssigneeManagerId.Value);
            }

            if (request.IsCompleted.HasValue)
            {
                query = query.Where(t => t.IsCompleted == request.IsCompleted.Value);
            }

            if (request.FromDate.HasValue)
            {
                query = query.Where(t => t.Deadline >= request.FromDate.Value);
            }

            if (request.ToDate.HasValue)
            {
                query = query.Where(t => t.Deadline <= request.ToDate.Value);
            }

            var tasks = await query
                .OrderBy(t => t.IsCompleted)
                .ThenBy(t => t.Deadline)
                .ToListAsync(cancellationToken);

            return tasks.Select(t => new ManagerTaskDTO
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
