using Application.Exceptions;
using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.CheckListTemplates.Queries.GetCheckListTemplate
{
    public class GetCheckListTemplateQueryHandler : IRequestHandler<GetCheckListTemplateQuery, CheckListTemplate>
    {
        private readonly IDbContext _dbContext;

        public GetCheckListTemplateQueryHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<CheckListTemplate> Handle(GetCheckListTemplateQuery request, CancellationToken cancellationToken)
        {
            return await _dbContext.CheckListTemplates
                .AsNoTracking()
                .Include(t => t.Items)
                .FirstOrDefaultAsync(t => t.CheckListTemplateId == request.Id, cancellationToken)
                    ?? throw new NotFoundException(nameof(CheckListTemplate), request.Id.ToString());
        }
    }
}