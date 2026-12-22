using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Application.Interfaces;
using Domain.DTO.Requests;
using Domain.enums;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Requests.Queries.GetClosingRequests
{
    public class GetClosingRequestsQueryHandler : IRequestHandler<GetClosingRequestsQuery, List<ClosingRequestDTO>>
    {
        private readonly IDbContext _dbContext;

        public GetClosingRequestsQueryHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<List<ClosingRequestDTO>> Handle(GetClosingRequestsQuery request, CancellationToken cancellationToken)
        {
            var currentManager = await _dbContext.Managers
                .AsNoTracking()
                .FirstOrDefaultAsync(m => m.AdminId == request.AdminId, cancellationToken);

            var currentManagerId = currentManager?.ManagerId ?? request.AdminId;

            var baseQuery = _dbContext.Requests
                .AsNoTracking()
                .Include(r => r.Client)
                .Include(r => r.Manager)
                .Include(r => r.Experiencies)
                    .ThenInclude(e => e.AdditionalWork)
                .Where(r => r.Status == Status.Finished && r.FinishedAt != null && !r.IsFileAttached && r.RequestType != RequestType.Production);

            IQueryable<Domain.Request> query;

            if (!request.IsSuperAdmin)
            {
                // Regular Admin: only own finished requests without additional works
                query = baseQuery.Where(r => r.Manager.ManagerId == currentManagerId &&
                                             !r.Experiencies.Any(e => e.AdditionalWork != null && !e.IsArchive));
            }
            else
            {
                // SuperAdmin:
                if (request.FilterManagerId.HasValue && request.FilterManagerId.Value > 0)
                {
                    if (request.FilterManagerId.Value == currentManagerId)
                    {
                        // SuperAdmin selected himself: own requests + subordinates' requests with additional works
                        query = baseQuery.Where(r => r.Manager.ManagerId == currentManagerId ||
                                                     r.Experiencies.Any(e => e.AdditionalWork != null && !e.IsArchive));
                    }
                    else
                    {
                        // SuperAdmin selected another manager: show that manager's closing requests
                        var selectedManagerId = request.FilterManagerId.Value;
                        query = baseQuery.Where(r => r.Manager.ManagerId == selectedManagerId);
                    }
                }
                else
                {
                    // Default for SuperAdmin: own requests + subordinates' requests with additional works
                    query = baseQuery.Where(r => r.Manager.ManagerId == currentManagerId ||
                                                 r.Experiencies.Any(e => e.AdditionalWork != null && !e.IsArchive));
                }
            }

            var list = await query.ToListAsync(cancellationToken);

            var now = DateTime.Now;

            var result = list.Select(r =>
            {
                var finishedAt = r.FinishedAt ?? r.Date;
                var daysPassed = (int)(now - finishedAt).TotalDays;
                if (daysPassed < 0) daysPassed = 0;

                var hasAddWorks = r.Experiencies?.Any(e => e.AdditionalWork != null && !e.IsArchive) ?? false;

                return new ClosingRequestDTO
                {
                    RequestId = r.RequestId,
                    Date = r.Date,
                    ClientId = r.Client?.ClientId ?? 0,
                    ClientName = r.Client?.Name ?? string.Empty,
                    ReasonRequest = r.ReasonRequest ?? string.Empty,
                    ManagerId = r.Manager?.ManagerId ?? 0,
                    ManagerName = r.Manager?.Name ?? string.Empty,
                    FinishedAt = r.FinishedAt,
                    DaysSinceFinished = daysPassed,
                    IsOverdue = daysPassed > 5,
                    HasAdditionalWorks = hasAddWorks,
                    RequestType = r.RequestType,
                    ParentId = r.ParentId,
                };
            })
            .OrderByDescending(r => r.IsOverdue)
            .ThenByDescending(r => r.DaysSinceFinished)
            .ThenByDescending(r => r.FinishedAt)
            .ToList();

            return result;
        }
    }
}
