using Application.Interfaces;
using Domain;
using Domain.enums;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Application.Exceptions;

namespace Application.Experiences.Commands.CreateExperience
{
    public class CreateExperienceCommandHandler : IRequestHandler<CreateExperienceCommand, Experience>
    {
        private readonly IDbContext _dbContext;

        public CreateExperienceCommandHandler(IDbContext dbContext) => _dbContext = dbContext;

        public async Task<Experience> Handle(CreateExperienceCommand request, CancellationToken cancellationToken)
        {
            var req = await _dbContext.Requests.FirstOrDefaultAsync(r => r.RequestId == request.RequestId, cancellationToken) ?? 
                throw new NotFoundException(nameof(Experience.Request), request.RequestId.ToString());

            if (req.IsFileAttached)
            {
                throw new InvalidOperationException("Нельзя создать выезд для заявки, закрытой актом бухгалтерии.");
            }

            var workers = await Application.Accounts.AccountRules.ResolveWorkersAsync(
                _dbContext, request.WorkersId ?? Enumerable.Empty<int>(), null, cancellationToken);

            var garant = req.RequestType == RequestType.Guarantee || request.Garant;
            var entity = new Experience()
            {
                Request = req,
                Workers = workers,
                Date = request.Date,
                Garant = garant,
                IsSubcontractWork = garant && request.IsSubcontractWork,
                DoneWork = request.DoneWork ?? string.Empty,
                UsedMaterials = request.UsedMaterials ?? string.Empty,
				IsWorkDone = request.IsWorkDone,
				RemainWork = request.RemainWork ?? string.Empty,
				IsWorkPlaceClean = request.IsWorkPlaceClean,
                IsTaskAccepted = request.IsTaskAccepted,
				TimeStart = request.TimeStart,
                TimeEnd = request.TimeEnd,
				WorkPlan = request.WorkPlan ?? string.Empty,
				DifficultyType = request.DifficultyType ?? ExperienceDifficultyType.NoSurcharge,
				ReportState = Domain.enums.ReportState.None,
            };

            await _dbContext.Experiences.AddAsync(entity, cancellationToken);
            await _dbContext.SaveChangesAsync(cancellationToken);

            return entity;
        }
    }
}
