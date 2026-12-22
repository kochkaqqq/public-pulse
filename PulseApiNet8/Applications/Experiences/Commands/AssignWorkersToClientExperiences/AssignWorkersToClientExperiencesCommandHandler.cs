using Application.Interfaces;
using Application.Experiences.WorkAssessments;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Experiences.Commands.AssignWorkersToClientExperiences
{
    public class AssignWorkersToClientExperiencesCommandHandler : IRequestHandler<AssignWorkersToClientExperiencesCommand, bool>
    {
        private readonly IDbContext _dbContext;

        private readonly Application.Chats.ChatLifecycle? _chats;
        public AssignWorkersToClientExperiencesCommandHandler(IDbContext dbContext, Application.Chats.ChatLifecycle? chats = null)
        { _dbContext = dbContext; _chats = chats; }

        public async Task<bool> Handle(AssignWorkersToClientExperiencesCommand request, CancellationToken cancellationToken)
        {
            await using var chatTransaction = await Application.Chats.ChatMutation.BeginAsync(_dbContext, cancellationToken);
            var clientIds = await GetClientIds(request.ClientId, request.AllChildren, cancellationToken);

            var experiences = await _dbContext.Experiences
                .Include(e => e.Workers)
                .Include(e => e.Request)
                .Where(e => clientIds.Contains(e.Request.Client.ClientId))
                .Where(e => !e.IsArchive)
                .ToListAsync(cancellationToken);

            if (request.DateFrom != null)
                experiences = experiences.Where(e => e.Date >= request.DateFrom.Value).ToList();

            if (request.DateTo != null)
                experiences = experiences.Where(e => e.Date <= request.DateTo.Value).ToList();

            var assignments = new List<(Experience Experience, List<Worker> Workers)>();
            var chatBefore = new List<(Guid ChatId, int[] Recipients)?>();
            if (_chats != null)
                foreach (var exp in experiences) chatBefore.Add(await _chats.ExperienceRecipientsAsync(exp.ExperienceId, cancellationToken));
            // Validate even when no experiences match, and never silently drop an ID.
            var allWorkers = await _dbContext.Workers.Where(w => request.WorkerIds.Contains(w.WorkerId)).ToListAsync(cancellationToken);
            if (allWorkers.Count != request.WorkerIds.Distinct().Count())
                throw new Application.Accounts.AccountValidationException("Один из сотрудников не существует.");
            if (experiences.Count == 0 && allWorkers.Any(w => w.IsArchive))
                throw new Application.Accounts.AccountValidationException("Нельзя назначить удалённого сотрудника.");
            foreach (var exp in experiences)
            {
                var workers = await Application.Accounts.AccountRules.ResolveWorkersAsync(_dbContext,
                    request.WorkerIds, exp.Workers.Select(w => w.WorkerId), cancellationToken);
                assignments.Add((exp, workers));
            }

            var experienceIds = experiences.Select(e => e.ExperienceId).ToArray();
            await _dbContext.ExperienceWorkAssessments.Include(a => a.Reasons)
                .Where(a => experienceIds.Contains(a.ExperienceId)).LoadAsync(cancellationToken);
            foreach (var (exp, workers) in assignments)
            {
                foreach (var removed in exp.Workers.Where(w => !request.WorkerIds.Contains(w.WorkerId)).ToList())
                    exp.Workers.Remove(removed);
                foreach (var added in workers.Where(w => !exp.Workers.Any(e => e.WorkerId == w.WorkerId)))
                    exp.Workers.Add(added);
                WorkAssessmentService.UpdateRoster(_dbContext, exp);
            }

            await _dbContext.SaveChangesAsync(cancellationToken);
            await chatTransaction.CommitAsync(cancellationToken);
            if (_chats != null)
                foreach (var before in chatBefore) await _chats.ExperienceChangedAsync(before);
            return true;
        }

        private async Task<List<int>> GetClientIds(int clientId, bool includeChildren, CancellationToken cancellationToken)
        {
            var ids = new List<int> { clientId };

            if (includeChildren)
            {
                var children = await GetDescendantIds(clientId, cancellationToken);
                ids.AddRange(children);
            }

            return ids;
        }

        private async Task<List<int>> GetDescendantIds(int parentId, CancellationToken cancellationToken)
        {
            var result = new List<int>();

            var directChildren = await _dbContext.Clients
                .Where(c => c.ParentId == parentId && !c.IsArchive)
                .Select(c => c.ClientId)
                .ToListAsync(cancellationToken);

            foreach (var childId in directChildren)
            {
                result.Add(childId);
                var grandChildren = await GetDescendantIds(childId, cancellationToken);
                result.AddRange(grandChildren);
            }

            return result;
        }
    }
}
