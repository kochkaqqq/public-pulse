using Application.Exceptions;
using Application.Experiences.WorkAssessments;
using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;
using static Microsoft.EntityFrameworkCore.DbLoggerCategory.Database;

namespace Application.Experiences.Commands.UpdateExperience
{
    public class UpdateExperienceCommandHandler : IRequestHandler<UpdateExperienceCommand, Experience>
    {
        private readonly IDbContext _dbContext;

        private readonly Application.Chats.ChatLifecycle? _chats;
        public UpdateExperienceCommandHandler(IDbContext dbContext, Application.Chats.ChatLifecycle? chats = null)
        { _dbContext = dbContext; _chats = chats; }

        public async Task<Experience> Handle(UpdateExperienceCommand request, CancellationToken cancellationToken)
        {
            await using var chatTransaction = await Application.Chats.ChatMutation.BeginAsync(_dbContext, cancellationToken);
            var chatBefore = _chats == null ? null : await _chats.ExperienceRecipientsAsync(request.ExperienceId, cancellationToken);
            var exp = await _dbContext.Experiences.Include(e => e.Workers)
				.Include(e => e.Request)
				.FirstOrDefaultAsync(exp => exp.ExperienceId == request.ExperienceId, cancellationToken) ??
                throw new NotFoundException(nameof(Experience), request.ExperienceId.ToString());

			if (request.WorkersId != null)
            {
                var workers = await Application.Accounts.AccountRules.ResolveWorkersAsync(_dbContext,
                    request.WorkersId, exp.Workers.Select(w => w.WorkerId), cancellationToken);
                foreach (var removed in exp.Workers.Where(w => !request.WorkersId.Contains(w.WorkerId)).ToList())
                    exp.Workers.Remove(removed);
                foreach (var added in workers.Where(w => !exp.Workers.Any(e => e.WorkerId == w.WorkerId)))
                    exp.Workers.Add(added);

                exp.WorkAssessment = await _dbContext.ExperienceWorkAssessments.Include(a => a.Reasons)
                    .SingleOrDefaultAsync(a => a.ExperienceId == exp.ExperienceId, cancellationToken);
                WorkAssessmentService.UpdateRoster(_dbContext, exp);
            }

            if (request.Date != null)
            {
                exp.Date = request.Date.Value;
            }

            if (request.Garant != null)
            {
                if (exp.Request != null && exp.Request.RequestType == Domain.enums.RequestType.Guarantee)
                {
                    exp.Garant = true;
                }
                else
                {
                    exp.Garant = request.Garant.Value;
                }
            }

            if (exp.Garant && request.IsSubcontractWork is bool isSubcontractWork)
            {
                exp.IsSubcontractWork = isSubcontractWork;
            }

            if (!string.IsNullOrEmpty(request.WorkPlan))
            {
                exp.WorkPlan = request.WorkPlan;
            }

            if (!string.IsNullOrEmpty(request.DoneWork))
            {
                exp.DoneWork = request.DoneWork;
            }

            if (!string.IsNullOrEmpty(request.UsedMaterials))
            {
                exp.UsedMaterials = request.UsedMaterials;
            }

            if (request.IsWorkDone != null)
            {
                exp.IsWorkDone = request.IsWorkDone.Value;
            }

            if (request.DifficultyType.HasValue)
            {
                exp.DifficultyType = request.DifficultyType.Value;
            }

            if (request.RemainWork != null)
            {
                exp.RemainWork = request.RemainWork;
            }

            if (request.IsWorkPlaceClean != null)
            {
                exp.IsWorkPlaceClean = request.IsWorkPlaceClean.Value;
            }

            if (request.IsTaskAccepted != null)
            {
                exp.IsTaskAccepted = request.IsTaskAccepted.Value;
            }

            if (request.TimeStart != null)
            {
                exp.TimeStart = request.TimeStart.Value;
            }

            if (request.TimeEnd != null)
            {
                exp.TimeEnd = request.TimeEnd.Value;
            }

			if (request.ReportState != null)
			{
				exp.ReportState = request.ReportState.Value;
			}

            await _dbContext.SaveChangesAsync(cancellationToken);
            await chatTransaction.CommitAsync(cancellationToken);
            if (_chats != null) await _chats.ExperienceChangedAsync(chatBefore);

            return exp;
        }
	}
}
