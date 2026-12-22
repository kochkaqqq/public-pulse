using Application.Exceptions;
using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.AdditionalWorks.Commands.DeleteAdditionalWork
{
    public class DeleteAdditionalWorkCommandHandler : IRequestHandler<DeleteAdditionalWorkCommand>
    {
        private readonly IDbContext _dbContext;

        public DeleteAdditionalWorkCommandHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task Handle(DeleteAdditionalWorkCommand request, CancellationToken cancellationToken)
        {
            if (!request.IsSuperAdmin)
                throw new NoAccessException();

            var additionalWork = await _dbContext.AdditionalWorks
                .FirstOrDefaultAsync(a => a.ExperienceId == request.ExperienceId, cancellationToken);

            if (additionalWork != null)
            {
                _dbContext.AdditionalWorks.Remove(additionalWork);
                await _dbContext.SaveChangesAsync(cancellationToken);
            }
        }
    }
}
