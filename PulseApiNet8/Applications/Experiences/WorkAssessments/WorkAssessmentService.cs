using Application.Chats;
using Application.Exceptions;
using Application.Interfaces;
using Domain;
using Domain.enums;
using Microsoft.EntityFrameworkCore;

namespace Application.Experiences.WorkAssessments;

public sealed record WorkAssessmentReason(WorkAssessmentReasonType Type, int[] WorkerIds, string? OtherText);

public sealed record WorkAssessmentInput(bool? HasRemarks, WorkAssessmentReason[]? Reasons);

public sealed record WorkAssessmentResult(bool HasRemarks, WorkAssessmentReason[] Reasons);

public sealed record WorkAssessmentDetails(WorkAssessmentResult? Assessment, bool IsArchived);

public sealed class WorkAssessmentValidationException(string message) : Exception(message);

public sealed class WorkAssessmentService(IDbContext db)
{
    public async Task<WorkAssessmentDetails> GetAsync(int experienceId, bool includeArchive, CancellationToken ct)
    {
        var query = db.Experiences.AsNoTracking();
        if (includeArchive) query = query.IgnoreQueryFilters();
        var experience = await query.Include(e => e.WorkAssessment).ThenInclude(x => x!.Reasons)
            .SingleOrDefaultAsync(e => e.ExperienceId == experienceId, ct)
            ?? throw new NotFoundException(nameof(Experience), experienceId.ToString());

        return new(experience.WorkAssessment is { } assessment ? ToResult(assessment) : null, experience.IsArchive);
    }

    public async Task<WorkAssessmentResult> SaveAsync(int experienceId, WorkAssessmentInput input, CancellationToken ct)
    {
        // Roster updates and experience deletion already hold this transaction lock.
        await using var transaction = await ChatMutation.BeginAsync(db, ct);
        var experience = await db.Experiences.Include(e => e.Workers)
            .Include(e => e.WorkAssessment).ThenInclude(x => x!.Reasons).AsSplitQuery()
            .SingleOrDefaultAsync(e => e.ExperienceId == experienceId, ct)
            ?? throw new NotFoundException(nameof(Experience), experienceId.ToString());

        var reasons = Validate(input, experience.Workers.Select(w => w.WorkerId).ToHashSet());
        var assessment = experience.WorkAssessment;
        if (assessment is null)
        {
            assessment = new ExperienceWorkAssessment { ExperienceId = experienceId };
            db.ExperienceWorkAssessments.Add(assessment);
        }

        assessment.HasRemarks = input.HasRemarks == true;
        foreach (var existing in assessment.Reasons.ToArray())
        {
            if (!reasons.ContainsKey(existing.Type)) assessment.Reasons.Remove(existing);
        }

        foreach (var (type, reason) in reasons)
        {
            var existing = assessment.Reasons.SingleOrDefault(r => r.Type == type);
            if (existing is null)
            {
                existing = new ExperienceWorkAssessmentReason { ExperienceId = experienceId, Type = type };
                assessment.Reasons.Add(existing);
            }
            existing.WorkerIds = reason.WorkerIds.Distinct().Order().ToArray();
            existing.OtherText = type == WorkAssessmentReasonType.Other ? reason.OtherText!.Trim() : null;
        }

        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return ToResult(assessment);
    }

    public async Task DeleteAsync(int experienceId, CancellationToken ct)
    {
        await using var transaction = await ChatMutation.BeginAsync(db, ct);
        var experience = await db.Experiences.Include(e => e.WorkAssessment)
            .SingleOrDefaultAsync(e => e.ExperienceId == experienceId, ct)
            ?? throw new NotFoundException(nameof(Experience), experienceId.ToString());

        if (experience.WorkAssessment is { } assessment)
        {
            db.ExperienceWorkAssessments.Remove(assessment);
            await db.SaveChangesAsync(ct);
        }

        await transaction.CommitAsync(ct);
    }

    public static void UpdateRoster(IDbContext db, Experience experience)
    {
        if (experience.WorkAssessment is not { } assessment) return;

        var workerIds = experience.Workers.Select(w => w.WorkerId).ToHashSet();
        foreach (var reason in assessment.Reasons.ToArray())
        {
            var retained = reason.WorkerIds.Where(workerIds.Contains).ToArray();
            if (retained.Length == 0) assessment.Reasons.Remove(reason);
            else if (retained.Length != reason.WorkerIds.Length) reason.WorkerIds = retained;
        }

        if (workerIds.Count == 0 || (assessment.HasRemarks && assessment.Reasons.Count == 0))
            db.ExperienceWorkAssessments.Remove(assessment);
    }

    private static Dictionary<WorkAssessmentReasonType, WorkAssessmentReason> Validate(
        WorkAssessmentInput input, HashSet<int> assignedWorkers)
    {
        if (assignedWorkers.Count == 0)
            throw new WorkAssessmentValidationException("Сначала назначьте сотрудников на выезд.");
        if (input.HasRemarks is null)
            throw new WorkAssessmentValidationException("Выберите результат оценки работы.");

        var reasons = input.Reasons ?? [];
        if (input.HasRemarks == true && reasons.Length == 0)
            throw new WorkAssessmentValidationException("Укажите хотя бы одну причину замечаний.");
        if (input.HasRemarks == false && reasons.Length > 0)
            throw new WorkAssessmentValidationException("Причины можно указать только при наличии замечаний.");

        var result = new Dictionary<WorkAssessmentReasonType, WorkAssessmentReason>();
        foreach (var reason in reasons)
        {
            if (reason is null || !Enum.IsDefined(reason.Type) || !result.TryAdd(reason.Type, reason))
                throw new WorkAssessmentValidationException("Укажите известные, неповторяющиеся причины.");
            if (reason.WorkerIds is not { Length: > 0 } || reason.WorkerIds.Any(id => !assignedWorkers.Contains(id)))
                throw new WorkAssessmentValidationException("Для каждой причины выберите сотрудников, назначенных на выезд.");
            if (reason.Type == WorkAssessmentReasonType.Other && string.IsNullOrWhiteSpace(reason.OtherText))
                throw new WorkAssessmentValidationException("Опишите причину «Другое».");
        }

        return result;
    }

    private static WorkAssessmentResult ToResult(ExperienceWorkAssessment assessment) =>
        new(assessment.HasRemarks, assessment.Reasons.OrderBy(x => x.Type)
            .Select(x => new WorkAssessmentReason(x.Type, x.WorkerIds, x.OtherText)).ToArray());
}
