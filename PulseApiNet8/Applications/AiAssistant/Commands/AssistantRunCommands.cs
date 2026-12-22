using Application.Chats;
using Application.Interfaces;
using Domain.Chats;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Application.AiAssistant.Commands;

public record ClaimAssistantRunCommand : IRequest<AssistantLease?>;
public record AssistantLease(Guid RunId, Guid ChatId, Guid QuestionMessageId, Guid Token, ChatActor Actor, int Attempt = 1);
public record FinishAssistantRunCommand(AssistantLease Lease, AssistantAnswer? Answer, string? ErrorCode,
    bool Transient = false, TimeSpan? RetryAfter = null, long DurationMilliseconds = 0, AssistantUsage? Usage = null) : IRequest<bool>;
public record RetryAssistantRunCommand(ChatActor Actor, Guid ChatId, Guid RunId) : IRequest<AssistantRunDto>;

public sealed class AssistantRunCommandHandlers(IDbContext db, ChatAccessPolicy access, IChatEventPublisher publisher,
    IOptions<AssistantOptions> options, TimeProvider clock) :
    IRequestHandler<ClaimAssistantRunCommand, AssistantLease?>,
    IRequestHandler<FinishAssistantRunCommand, bool>,
    IRequestHandler<RetryAssistantRunCommand, AssistantRunDto>
{
    public static AssistantRunDto Dto(AssistantRun r) => new(r.Id, r.ChatId, r.QuestionMessageId, r.AnswerMessageId,
        r.Status, r.Attempts, r.ErrorCode, r.CreatedAt, r.FinishedAt);

    public async Task<AssistantLease?> Handle(ClaimAssistantRunCommand request, CancellationToken ct)
    {
        if (!options.Value.Enabled) return null;
        db.ChangeTracker.Clear();
        await using var tx = await ChatMutation.BeginAsync(db, ct);
        var now = clock.GetUtcNow().UtcDateTime;
        var run = await db.AssistantRuns.Where(r => r.Status == AssistantRunStatuses.Queued && r.AvailableAt <= now
                || r.Status == AssistantRunStatuses.Running && r.LeaseExpiresAt <= now)
            .OrderBy(r => r.CreatedAt).ThenBy(r => r.Id).FirstOrDefaultAsync(ct);
        if (run == null) { await tx.CommitAsync(ct); return null; }
        var chat = await db.Chats.SingleAsync(c => c.Id == run.ChatId && c.Kind == ChatKinds.Assistant, ct);
        var ownerId = chat.OwnerAdminId;
        chat.Revision++;
        var owner = await access.ActiveAccounts.Where(a => a.AdminId == ownerId).Select(a => new { a.AdminId, a.SessionVersion }).SingleOrDefaultAsync(ct);
        AssistantLease? lease = null;
        if (owner == null) { run.Status = AssistantRunStatuses.Cancelled; run.ErrorCode = "account_inactive"; run.FinishedAt = now; }
        else if (run.Attempts >= options.Value.MaxAttempts)
        { run.Status = AssistantRunStatuses.Failed; run.ErrorCode = "attempts_exhausted"; run.FinishedAt = now; }
        else
        {
            run.Status = AssistantRunStatuses.Running; run.Attempts++; run.ErrorCode = null;
            run.LeaseToken = Guid.NewGuid(); run.LeaseExpiresAt = now.AddSeconds(options.Value.AttemptTimeoutSeconds + 30);
            lease = new(run.Id, run.ChatId, run.QuestionMessageId, run.LeaseToken.Value, new(owner.AdminId, owner.SessionVersion), run.Attempts);
        }
        if (lease == null) { run.LeaseToken = null; run.LeaseExpiresAt = null; }
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
        await publisher.PublishAsync(new(run.ChatId, "assistantRunChanged", run.QuestionMessageId));
        return lease;
    }

    public async Task<bool> Handle(FinishAssistantRunCommand r, CancellationToken ct)
    {
        db.ChangeTracker.Clear();
        await using var tx = await ChatMutation.BeginAsync(db, ct);
        var now = clock.GetUtcNow().UtcDateTime;
        var run = await db.AssistantRuns.SingleOrDefaultAsync(x => x.Id == r.Lease.RunId && x.ChatId == r.Lease.ChatId, ct);
        if (run == null || run.Status != AssistantRunStatuses.Running || run.LeaseToken != r.Lease.Token || run.LeaseExpiresAt <= now)
        { await tx.CommitAsync(ct); return false; }
        var chat = await db.Chats.SingleAsync(c => c.Id == run.ChatId, ct);
        run.InputTokens += r.Answer?.InputTokens ?? r.Usage?.InputTokens ?? 0;
        run.OutputTokens += r.Answer?.OutputTokens ?? r.Usage?.OutputTokens ?? 0;
        run.ModelCalls += r.Answer?.ModelCalls ?? r.Usage?.ModelCalls ?? 0;
        run.ToolCalls += r.Answer?.ToolCalls ?? r.Usage?.ToolCalls ?? 0;
        if (!await access.ActiveAccounts.AnyAsync(a => a.AdminId == chat.OwnerAdminId, ct))
        { run.Status = AssistantRunStatuses.Cancelled; run.ErrorCode = "account_inactive"; }
        else if (r.Answer != null)
        {
            var answer = r.Answer;
            if (string.IsNullOrWhiteSpace(answer.Text) || answer.Text.Length > 16000 || answer.References.Count > options.Value.MaxReferences)
                throw new AssistantModelException("invalid_answer");
            var message = new ChatMessage { ChatId = chat.Id, Sequence = chat.NextSequence++, AuthorKind = "assistant",
                AuthorAdminId = null, ClientMessageId = Guid.NewGuid(), AssistantRunId = run.Id, Text = answer.Text,
                ReplyToMessageId = run.QuestionMessageId, ReferencesJson = AssistantJson.Serialize(answer.References), CreatedAt = now };
            db.ChatMessages.Add(message);
            run.AnswerMessageId = message.Id; run.Status = AssistantRunStatuses.Completed; run.ErrorCode = null;
            chat.LastMessageAt = now;
        }
        else
        {
            run.ErrorCode = r.ErrorCode ?? "assistant_failed";
            if (r.Transient && run.Attempts < options.Value.MaxAttempts)
            {
                run.Status = AssistantRunStatuses.Queued;
                // Retry-After is a lower bound, never truncated into an earlier retry.
                var seconds = Math.Max(Math.Pow(2, run.Attempts), r.RetryAfter?.TotalSeconds ?? 0);
                run.AvailableAt = now.AddSeconds(Math.Max(1, Math.Min(seconds, (DateTime.MaxValue - now).TotalSeconds - 1)));
            }
            else run.Status = AssistantRunStatuses.Failed;
        }
        run.DurationMilliseconds += r.DurationMilliseconds;
        run.LeaseToken = null; run.LeaseExpiresAt = null;
        if (run.Status != AssistantRunStatuses.Queued) run.FinishedAt = now;
        chat.Revision++;
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
        if (run.AnswerMessageId.HasValue) await publisher.PublishAsync(new(chat.Id, "messageCreated", run.AnswerMessageId));
        await publisher.PublishAsync(new(chat.Id, "assistantRunChanged", run.QuestionMessageId));
        return true;
    }

    public async Task<AssistantRunDto> Handle(RetryAssistantRunCommand r, CancellationToken ct)
    {
        options.Value.EnsureEnabled();
        await using var tx = await ChatMutation.BeginAsync(db, ct);
        var chat = await access.ReadAsync(r.ChatId, r.Actor, ct);
        if (chat.Kind != ChatKinds.Assistant) throw ChatException.Unavailable();
        var run = await db.AssistantRuns.SingleOrDefaultAsync(x => x.Id == r.RunId && x.ChatId == r.ChatId, ct) ?? throw ChatException.Unavailable();
        if (run.Status != AssistantRunStatuses.Failed) throw new ChatException(409, "assistant_retry_unavailable", "Повтор доступен только после ошибки.");
        if (await db.AssistantRuns.AnyAsync(x => x.ChatId == r.ChatId && (x.Status == "queued" || x.Status == "running"), ct))
            throw new ChatException(409, "assistant_busy", "Дождитесь завершения предыдущего запроса.");
        if (await db.ChatMessages.AnyAsync(m => m.ChatId == chat.Id && m.Sequence > db.ChatMessages.Where(q => q.Id == run.QuestionMessageId).Select(q => q.Sequence).First(), ct))
            throw new ChatException(409, "assistant_retry_unavailable", "После этого запроса уже есть новые сообщения. Отправьте вопрос заново.");
        run.Status = AssistantRunStatuses.Queued; run.Attempts = 0; run.ErrorCode = null; run.FinishedAt = null;
        run.LeaseToken = null; run.LeaseExpiresAt = null; run.AvailableAt = clock.GetUtcNow().UtcDateTime;
        chat.Revision++;
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
        await publisher.PublishAsync(new(chat.Id, "assistantRunChanged", run.QuestionMessageId));
        return Dto(run);
    }
}
