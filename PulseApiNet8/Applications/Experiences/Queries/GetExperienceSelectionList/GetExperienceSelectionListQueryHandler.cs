using Application.Interfaces;
using Domain.DTO.Experiences;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Experiences.Queries.GetExperienceSelectionList
{
    public class GetExperienceSelectionListQueryHandler : IRequestHandler<GetExperienceSelectionListQuery, IEnumerable<ExperienceSelectionDTO>>
    {
        private readonly IDbContext _dbContext;

        public GetExperienceSelectionListQueryHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<IEnumerable<ExperienceSelectionDTO>> Handle(GetExperienceSelectionListQuery request, CancellationToken cancellationToken)
        {
            return await _dbContext.Experiences
                .Include(e => e.Request).ThenInclude(r => r.Client)
                .AsNoTracking()
                .Select(e => new ExperienceSelectionDTO
                {
                    ExperienceId = e.ExperienceId,
                    ClientName = e.Request.Client.Name,
                    Date = e.Date.ToString("dd.MM.yyyy"),
                    RequestTitle = e.Request.ReasonRequest,
                })
                .OrderByDescending(e => e.ExperienceId)
                .ToArrayAsync(cancellationToken);
        }
    }
}
