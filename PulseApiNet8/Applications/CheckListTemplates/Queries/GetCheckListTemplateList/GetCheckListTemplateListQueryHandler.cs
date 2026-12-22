using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.CheckListTemplates.Queries.GetCheckListTemplateList
{
    public class GetCheckListTemplateListQueryHandler : IRequestHandler<GetCheckListTemplateListQuery, List<CheckListTemplate>>
    {
        private readonly IDbContext _dbContext;

        public GetCheckListTemplateListQueryHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<List<CheckListTemplate>> Handle(GetCheckListTemplateListQuery request, CancellationToken cancellationToken)
        {
            return await _dbContext.CheckListTemplates
                .AsNoTracking()
                .Include(t => t.Items)
                .ToListAsync(cancellationToken);
        }
    }
}