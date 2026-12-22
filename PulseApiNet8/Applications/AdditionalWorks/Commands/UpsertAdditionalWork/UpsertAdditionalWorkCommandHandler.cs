using Application.Exceptions;
using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.AdditionalWorks.Commands.UpsertAdditionalWork
{
    public class UpsertAdditionalWorkCommandHandler : IRequestHandler<UpsertAdditionalWorkCommand, AdditionalWork>
    {
        private readonly IDbContext _dbContext;

        public UpsertAdditionalWorkCommandHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<AdditionalWork> Handle(UpsertAdditionalWorkCommand request, CancellationToken cancellationToken)
        {
            var experience = await _dbContext.Experiences
                .Include(e => e.AdditionalWork)
                .FirstOrDefaultAsync(e => e.ExperienceId == request.ExperienceId, cancellationToken)
                ?? throw new NotFoundException(nameof(Experience), request.ExperienceId.ToString());

            if (experience.AdditionalWork == null)
            {
                var isSigned = false;
                if (request.IsSignedByHead.HasValue && request.IsSignedByHead.Value)
                {
                    if (!request.IsSuperAdmin)
                        throw new NoAccessException();
                    isSigned = true;
                }

                var entity = new AdditionalWork
                {
                    ExperienceId = experience.ExperienceId,
                    Experience = experience,
                    Description = request.Description ?? string.Empty,
                    UsedMaterials = request.UsedMaterials ?? string.Empty,
                    IsSignedByHead = isSigned
                };

                await _dbContext.AdditionalWorks.AddAsync(entity, cancellationToken);
                await _dbContext.SaveChangesAsync(cancellationToken);
                return entity;
            }
            else
            {
                var entity = experience.AdditionalWork;
                entity.Description = request.Description ?? string.Empty;
                entity.UsedMaterials = request.UsedMaterials ?? string.Empty;

                if (request.IsSignedByHead.HasValue && request.IsSignedByHead.Value != entity.IsSignedByHead)
                {
                    if (!request.IsSuperAdmin)
                        throw new NoAccessException();
                    entity.IsSignedByHead = request.IsSignedByHead.Value;
                }

                await _dbContext.SaveChangesAsync(cancellationToken);
                return entity;
            }
        }
    }
}
