using Application.Exceptions;
using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.CheckListTemplates.Commands.UpdateCheckListTemplate
{
    public class UpdateCheckListTemplateCommandHandler : IRequestHandler<UpdateCheckListTemplateCommand, CheckListTemplate>
    {
        private readonly IDbContext _dbContext;

        public UpdateCheckListTemplateCommandHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<CheckListTemplate> Handle(UpdateCheckListTemplateCommand request, CancellationToken cancellationToken)
        {
            var entity = await _dbContext.CheckListTemplates
                .Include(t => t.Items)
                .FirstOrDefaultAsync(t => t.CheckListTemplateId == request.Id, cancellationToken)
                    ?? throw new NotFoundException(nameof(CheckListTemplate), request.Id.ToString());

            if (!string.IsNullOrEmpty(request.Name))
                entity.Name = request.Name;

            if (request.Items != null)
            {
                entity.Items.Clear();

                foreach (var item in request.Items)
                {
                    entity.Items.Add(new CheckListTemplateItem
                    {
                        Name = item.Name,
                        ValueType = item.ValueType
                    });
                }
            }

            await _dbContext.SaveChangesAsync(cancellationToken);

            return entity;
        }
    }
}