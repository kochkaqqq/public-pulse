using Application.Exceptions;
using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.CheckListTemplates.Commands.DeleteCheckListTemplate
{
    public class DeleteCheckListTemplateCommandHandler : IRequestHandler<DeleteCheckListTemplateCommand, Unit>
    {
        private readonly IDbContext _dbContext;

        public DeleteCheckListTemplateCommandHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<Unit> Handle(DeleteCheckListTemplateCommand request, CancellationToken cancellationToken)
        {
            var entity = await _dbContext.CheckListTemplates
                .FirstOrDefaultAsync(t => t.CheckListTemplateId == request.Id, cancellationToken)
                    ?? throw new NotFoundException(nameof(CheckListTemplate), request.Id.ToString());

            _dbContext.CheckListTemplates.Remove(entity);
            await _dbContext.SaveChangesAsync(cancellationToken);

            return Unit.Value;
        }
    }
}