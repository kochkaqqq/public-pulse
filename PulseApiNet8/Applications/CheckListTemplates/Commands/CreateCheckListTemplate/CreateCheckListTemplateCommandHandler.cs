using Application.Interfaces;
using Domain;
using MediatR;

namespace Application.CheckListTemplates.Commands.CreateCheckListTemplate
{
    public class CreateCheckListTemplateCommandHandler : IRequestHandler<CreateCheckListTemplateCommand, CheckListTemplate>
    {
        private readonly IDbContext _dbContext;

        public CreateCheckListTemplateCommandHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<CheckListTemplate> Handle(CreateCheckListTemplateCommand request, CancellationToken cancellationToken)
        {
            var entity = new CheckListTemplate
            {
                Name = request.Name,
                Items = request.Items
                    .Select(i => new CheckListTemplateItem
                    {
                        Name = i.Name,
                        ValueType = i.ValueType
                    })
                    .ToList()
            };

            await _dbContext.CheckListTemplates.AddAsync(entity, cancellationToken);
            await _dbContext.SaveChangesAsync(cancellationToken);

            return entity;
        }
    }
}