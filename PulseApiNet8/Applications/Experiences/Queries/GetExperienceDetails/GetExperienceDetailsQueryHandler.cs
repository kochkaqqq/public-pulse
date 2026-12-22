using Application.Interfaces;
using Domain;
using MediatR;
using Application.Exceptions;
using Microsoft.EntityFrameworkCore;

namespace Application.Experiences.Queries.GetExperienceDetails
{
    public class GetExperienceDetailsQueryHandler : IRequestHandler<GetExperienceDetailsQuery, Experience>
    {
        private readonly IDbContext _dbContext;

        public GetExperienceDetailsQueryHandler(IDbContext dbContext) => _dbContext = dbContext;

        public async Task<Experience> Handle(GetExperienceDetailsQuery request, CancellationToken cancellationToken)
        {
            var query = _dbContext.Experiences.AsQueryable();
            if (request.IncludeArchive) query = query.IgnoreQueryFilters();
            var entity = await query
                .AsNoTrackingWithIdentityResolution()
                .Include(e => e.Request)
                .Include(e => e.Request.Client)
                .Include(e => e.Workers)
                .Include(e => e.WorkerReportInfos)
                .ThenInclude(wri => wri.Worker)
                .Include(e => e.WorkerReportInfos)
                .ThenInclude(wri => wri.Downtimes)
                .Include(e => e.CheckList)
                .ThenInclude(c => c.Items)
                .Include(e => e.AdditionalWork)
                .Include(e => e.EmailLogs)
                .ThenInclude(el => el.Manager)
                .FirstOrDefaultAsync(exp => exp.ExperienceId == request.Id, cancellationToken) ?? 
                    throw new NotFoundException(nameof(Experience), request.Id.ToString());

			return entity;
        }
    }
}
