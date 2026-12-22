using System.Text.Json;
using Application.Interfaces;
using Domain;
using Domain.Chats;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Application.Chats;

public class ChatLifecycle(IDbContext db, ChatAccessPolicy access, IChatEventPublisher publisher, ILogger<ChatLifecycle>? logger = null)
{
    public async Task<(Guid ChatId, int[] Recipients)?> ExperienceRecipientsAsync(int id, CancellationToken ct)
    {
        var chat = await db.Chats.SingleOrDefaultAsync(c => c.ExperienceId == id, ct);
        return chat == null ? null : (chat.Id, await access.RecipientIds(chat).ToArrayAsync(ct));
    }

    public async Task FreezeExperienceAsync(Experience experience, CancellationToken ct)
    {
        var chat = await db.Chats.SingleOrDefaultAsync(c => c.ExperienceId == experience.ExperienceId, ct);
        if (chat == null) return;
        var ids = await db.Experiences.IgnoreQueryFilters().Where(e => e.ExperienceId == experience.ExperienceId)
            .SelectMany(e => e.Workers).Where(w => w.AdminId.HasValue && !w.IsArchive)
            .Select(w => w.AdminId!.Value).Distinct().ToListAsync(ct);
        foreach (var id in ids) db.ChatFrozenWorkerMembers.Add(new() { ChatId = chat.Id, AdminId = id });
        chat.ContextSnapshot = JsonSerializer.Serialize(new { experience.ExperienceId, experience.Date, title = $"Выезд #{experience.ExperienceId}" });
        chat.ContextDeletedAt = DateTime.UtcNow;
        chat.ExperienceId = null;
        chat.Revision++;
    }

    public async Task DisabledAsync(int adminId, CancellationToken ct)
    {
        var groups = await db.Chats.Where(c => c.Kind == ChatKinds.Group && c.OwnerAdminId == adminId).ToListAsync(ct);
        foreach (var chat in groups)
        {
            chat.OwnerAdminId = await db.ChatMembers.Where(m => m.ChatId == chat.Id && m.LeftAt == null && m.AdminId != adminId
                && access.ActiveAccounts.Any(a => a.AdminId == m.AdminId)).OrderBy(m => m.JoinedAt).ThenBy(m => m.AdminId)
                .Select(m => (int?)m.AdminId).FirstOrDefaultAsync(ct);
            chat.Revision++;
        }
    }

    public Task ExperienceChangedAsync((Guid ChatId, int[] Recipients)? before) => before.HasValue
        ? publisher.PublishAsync(new(before.Value.ChatId, "membersChanged", AccessRecipients: before.Value.Recipients))
        : Task.CompletedTask;

    public async Task AccountChangedAsync(int adminId)
    {
        try
        {
            var chats = await db.Chats.AsNoTracking().Where(c => c.Kind == ChatKinds.General || c.Kind == ChatKinds.ManagerTask
                || c.Kind == ChatKinds.Experience || c.OwnerAdminId == adminId
                || c.Members.Any(m => m.AdminId == adminId)).Select(c => new { c.Id, c.Kind }).ToArrayAsync();
            foreach (var chat in chats)
            {
                if (chat.Kind == ChatKinds.Group) await publisher.PublishAsync(new(chat.Id, "metadataChanged"));
                await publisher.PublishAsync(new(chat.Id, "accessChanged", AccessRecipients: new[] { adminId }));
            }
        }
        catch (Exception e) { logger?.LogWarning("Chat account notification failed: {Code}", e.GetType().Name); }
    }
}
