using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Domain.Chats;
using Microsoft.EntityFrameworkCore;

namespace Application.Chats;

public partial class ChatService
{
    public async Task<ResourceResult<ChatDto>> ResolveAsync(ChatActor actor, string kind, int? target, CancellationToken ct)
    {
        await using var transaction = await ChatMutation.BeginAsync(db, ct);
        await access.EnsureSessionAsync(actor, ct);
        IQueryable<Chat> query = db.Chats.Where(c => c.Kind == kind);
        int? low = null, high = null;
        switch (kind)
        {
            case ChatKinds.Direct:
                if (!target.HasValue || target <= 0 || target == actor.AdminId) throw ChatException.Invalid("Выберите другого пользователя.");
                if (!await access.ActiveAccounts.AnyAsync(a => a.AdminId == target, ct)) throw ChatException.Unavailable();
                low = Math.Min(actor.AdminId, target.Value); high = Math.Max(actor.AdminId, target.Value);
                query = query.Where(c => c.DirectAdminLowId == low && c.DirectAdminHighId == high);
                break;
            case ChatKinds.General: break;
            case ChatKinds.Assistant:
                AssistantSettings.EnsureEnabled();
                query = query.Where(c => c.OwnerAdminId == actor.AdminId);
                break;
            case ChatKinds.ManagerTask:
                if (!await access.ManagementIds.ContainsAsync(actor.AdminId, ct)
                    || !await db.ManagerTasks.IgnoreQueryFilters().AnyAsync(t => t.ManagerTaskId == target, ct))
                    throw ChatException.Unavailable();
                query = query.Where(c => c.OriginEntityId == target);
                break;
            case ChatKinds.Experience:
                if (!await db.Experiences.IgnoreQueryFilters().AnyAsync(e => e.ExperienceId == target
                    && (access.ManagementIds.Contains(actor.AdminId) || e.Workers.Any(w => w.AdminId == actor.AdminId && !w.IsArchive)), ct))
                    throw ChatException.Unavailable();
                query = query.Where(c => c.OriginEntityId == target);
                break;
            default: throw ChatException.Invalid("Некорректный тип чата.");
        }
        var chat = await query.SingleOrDefaultAsync(ct);
        var created = chat == null;
        if (chat == null)
        {
            chat = new Chat { OwnerAdminId = kind == ChatKinds.Assistant ? actor.AdminId : null, Kind = kind, DirectAdminLowId = low, DirectAdminHighId = high,
                OriginEntityId = kind is ChatKinds.ManagerTask or ChatKinds.Experience ? target : null,
                ManagerTaskId = kind == ChatKinds.ManagerTask ? target : null,
                ExperienceId = kind == ChatKinds.Experience ? target : null };
            if (kind == ChatKinds.Assistant) chat.Members.Add(new ChatMember { AdminId = actor.AdminId });
            if (kind == ChatKinds.Direct)
            {
                chat.Members.Add(new ChatMember { AdminId = low!.Value });
                chat.Members.Add(new ChatMember { AdminId = high!.Value });
            }
            db.Chats.Add(chat);
            await db.SaveChangesAsync(ct);
        }
        await transaction.CommitAsync(ct);
        if (created && kind == ChatKinds.Direct) await publisher.PublishAsync(new(chat.Id, "metadataChanged", ActorAdminId: actor.AdminId));
        return new(await GetAsync(actor, chat.Id, ct), created);
    }

    public async Task<ChatDto> CreateGroupAsync(ChatActor actor, CreateGroupBody body, CancellationToken ct)
    {
        await using var transaction = await ChatMutation.BeginAsync(db, ct);
        await access.EnsureSessionAsync(actor, ct);
        var ids = (body.MemberAdminIds ?? Array.Empty<int>()).Append(actor.AdminId).Distinct().ToArray();
        if (ids.Length > 100) throw new ChatException(409, "group_capacity_exceeded", "В группе не больше 100 участников.");
        if (await access.ActiveAccounts.CountAsync(a => ids.Contains(a.AdminId), ct) != ids.Length) throw ChatException.Unavailable();
        var chat = new Chat { Kind = ChatKinds.Group, Title = Title(body.Title), OwnerAdminId = actor.AdminId };
        foreach (var id in ids) chat.Members.Add(new ChatMember { AdminId = id });
        db.Chats.Add(chat);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        await publisher.PublishAsync(new(chat.Id, "membersChanged", ActorAdminId: actor.AdminId));
        return await GetAsync(actor, chat.Id, ct);
    }

    private static string Title(string value)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Trim().EnumerateRunes().Count() > 120)
            throw ChatException.Invalid("Название группы: от 1 до 120 символов.");
        return value.Trim();
    }

    public Task RenameAsync(ChatActor actor, Guid id, string title, CancellationToken ct) => GroupAsync(actor, id, "rename", null, title, ct);
    public Task AddMembersAsync(ChatActor actor, Guid id, int[] ids, CancellationToken ct) => GroupAsync(actor, id, "add", ids, null, ct);
    public Task RemoveMemberAsync(ChatActor actor, Guid id, int member, CancellationToken ct) => GroupAsync(actor, id, "remove", new[] { member }, null, ct);
    public Task LeaveAsync(ChatActor actor, Guid id, CancellationToken ct) => GroupAsync(actor, id, "leave", null, null, ct);
    public Task TransferAsync(ChatActor actor, Guid id, int member, CancellationToken ct) => GroupAsync(actor, id, "transfer", new[] { member }, null, ct);

    private async Task GroupAsync(ChatActor actor, Guid id, string action, int[]? ids, string? title, CancellationToken ct)
    {
        await using var transaction = await ChatMutation.BeginAsync(db, ct);
        var chat = await access.ReadAsync(id, actor, ct);
        if (chat.Kind != ChatKinds.Group) throw ChatException.Forbidden();
        if (action != "leave") ChatAccessPolicy.EnsureOwner(chat, actor.AdminId);
        var members = await db.ChatMembers.Where(m => m.ChatId == id).ToListAsync(ct);
        var changedIds = new List<int>();
        switch (action)
        {
            case "rename": chat.Title = Title(title!); break;
            case "add":
                var add = (ids ?? Array.Empty<int>()).Distinct().ToArray();
                if (await access.ActiveAccounts.CountAsync(a => add.Contains(a.AdminId), ct) != add.Length) throw ChatException.Unavailable();
                var additional = add.Where(a => !members.Any(m => m.AdminId == a && m.LeftAt == null)).ToArray();
                if (members.Count(m => m.LeftAt == null) + additional.Length > 100)
                    throw new ChatException(409, "group_capacity_exceeded", "В группе не больше 100 участников.");
                foreach (var user in additional)
                {
                    var m = members.SingleOrDefault(m => m.AdminId == user);
                    if (m == null) db.ChatMembers.Add(new ChatMember { ChatId = id, AdminId = user });
                    else { m.LeftAt = null; m.JoinedAt = DateTime.UtcNow; }
                }
                changedIds.AddRange(additional);
                break;
            case "remove":
            case "leave":
                var leaving = action == "leave" ? actor.AdminId : ids![0];
                if (chat.OwnerAdminId == leaving)
                    throw new ChatException(409, "owner_transfer_required", "Сначала передайте владение группой.");
                var member = members.SingleOrDefault(m => m.AdminId == leaving && m.LeftAt == null);
                if (member != null) { member.LeftAt = DateTime.UtcNow; changedIds.Add(leaving); }
                break;
            case "transfer":
                var owner = ids![0];
                if (!members.Any(m => m.AdminId == owner && m.LeftAt == null)
                    || !await access.ActiveAccounts.AnyAsync(a => a.AdminId == owner, ct)) throw ChatException.Unavailable();
                chat.OwnerAdminId = owner;
                break;
        }
        chat.Revision++;
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        await publisher.PublishAsync(new(id, action == "rename" ? "metadataChanged" : "membersChanged",
            ActorAdminId: actor.AdminId, AccessRecipients: changedIds));
    }

    private async Task<ChatMember> StateAsync(Guid chatId, int adminId, CancellationToken ct)
    {
        var state = await db.ChatMembers.SingleOrDefaultAsync(m => m.ChatId == chatId && m.AdminId == adminId, ct);
        if (state != null) return state;
        state = new ChatMember { ChatId = chatId, AdminId = adminId };
        db.ChatMembers.Add(state);
        return state;
    }

    public async Task PreferencesAsync(ChatActor actor, Guid chatId, bool muted, CancellationToken ct)
    {
        await using var transaction = await ChatMutation.BeginAsync(db, ct);
        var chat = await access.ReadAsync(chatId, actor, ct);
        (await StateAsync(chatId, actor.AdminId, ct)).IsMuted = muted;
        chat.Revision++;
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        await publisher.PublishAsync(new(chatId, "preferencesChanged", ActorAdminId: actor.AdminId));
    }

    public async Task<ResourceResult<MessageDto>> SendAsync(ChatActor actor, Guid chatId, SendMessageBody body, CancellationToken ct)
    {
        await using var transaction = await ChatMutation.BeginAsync(db, ct);
        var chat = await access.ReadAsync(chatId, actor, ct);
        if (body.ClientMessageId == Guid.Empty) throw ChatException.Invalid("Нужен clientMessageId.");
        var ids = body.AttachmentIds ?? Array.Empty<Guid>();
        if (ids.Distinct().Count() != ids.Length || ids.Length > 10) throw ChatException.Invalid("Не больше 10 различных вложений.");
        var text = Normalize(body.Text);
        var fingerprint = Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new {
            chatId, text, body.ReplyToMessageId, attachmentIds = ids.OrderBy(id => id).ToArray()
        })));
        var existing = await db.ChatMessages.SingleOrDefaultAsync(m => m.AuthorAdminId == actor.AdminId && m.ClientMessageId == body.ClientMessageId, ct);
        if (existing != null)
        {
            if (existing.RequestFingerprint != fingerprint) throw new ChatException(409, "idempotency_conflict", "Ключ отправки уже использован для другого запроса.");
            await transaction.CommitAsync(ct);
            return new((await MessageDtosAsync(new[] { existing }, ct))[0], false);
        }
        if (chat.Kind == ChatKinds.Assistant)
        {
            AssistantSettings.EnsureEnabled();
            if (ids.Length != 0) throw ChatException.Invalid("ИИ-помощник принимает только текст.");
            if (await db.AssistantRuns.AnyAsync(r => r.ChatId == chatId && (r.Status == "queued" || r.Status == "running"), ct))
                throw new ChatException(409, "assistant_busy", "Дождитесь завершения предыдущего запроса.");
        }
        await RecoverOwnerAsync(chat, ct);
        ChatAccessPolicy.EnsureWritable(chat);
        ValidateText(text, ids.Length > 0);
        if (body.ReplyToMessageId.HasValue && !await db.ChatMessages.AnyAsync(m => m.ChatId == chatId && m.Id == body.ReplyToMessageId, ct))
            throw ChatException.Unavailable();
        var files = await db.ChatAttachments.Where(f => ids.Contains(f.Id)).ToListAsync(ct);
        if (files.Count != ids.Length || files.Any(f => f.ChatId != chatId || f.UploadedByAdminId != actor.AdminId
            || f.State != AttachmentStates.Pending || f.MessageId != null || f.ExpiresAt <= DateTime.UtcNow))
            throw new ChatException(409, "attachment_unavailable", "Вложение недоступно.");
        var message = new ChatMessage { ChatId = chatId, AuthorAdminId = actor.AdminId, ClientMessageId = body.ClientMessageId,
            Text = text, ReplyToMessageId = body.ReplyToMessageId, Sequence = chat.NextSequence++, RequestFingerprint = fingerprint };
        db.ChatMessages.Add(message);
        if (chat.Kind == ChatKinds.Assistant)
        {
            var run = new AssistantRun { ChatId = chatId, QuestionMessageId = message.Id };
            message.AssistantRunId = run.Id;
            db.AssistantRuns.Add(run);
        }
        foreach (var file in files) { file.MessageId = message.Id; file.State = AttachmentStates.Attached; file.ExpiresAt = null; }
        chat.LastMessageAt = message.CreatedAt;
        chat.Revision++;
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        await publisher.PublishAsync(new(chatId, "messageCreated", message.Id, actor.AdminId));
        if (chat.Kind == ChatKinds.Assistant) await publisher.PublishAsync(new(chatId, "assistantRunChanged", message.Id, actor.AdminId));
        return new((await MessageDtosAsync(new[] { message }, ct))[0], true);
    }

    private Application.AiAssistant.AssistantOptions AssistantSettings => assistantOptions?.Value ?? new();

    private static string? Normalize(string? text) => text?.Replace("\r\n", "\n");
    private static void ValidateText(string? text, bool hasAttachments)
    {
        if ((!hasAttachments && string.IsNullOrWhiteSpace(text)) || (text?.EnumerateRunes().Count() ?? 0) > 4096)
            throw ChatException.Invalid("Нужны текст до 4096 символов или вложение.");
    }

    public async Task<MessageDto> EditAsync(ChatActor actor, Guid chatId, Guid messageId, EditMessageBody body, CancellationToken ct)
    {
        await using var transaction = await ChatMutation.BeginAsync(db, ct);
        var chat = await access.ReadAsync(chatId, actor, ct);
        ChatAccessPolicy.EnsureWritable(chat);
        if (chat.Kind == ChatKinds.Assistant) throw ChatException.Forbidden();
        var message = await OwnMessageAsync(actor, chatId, messageId, ct);
        if (message.DeletedAt != null) throw ChatException.Unavailable();
        if (message.Version != Sequence(body.ExpectedVersion)) throw new ChatException(409, "version_conflict", "Сообщение уже изменено.");
        var text = Normalize(body.Text);
        ValidateText(text, await db.ChatAttachments.AnyAsync(f => f.MessageId == messageId && f.State == AttachmentStates.Attached, ct));
        message.Text = text; message.EditedAt = DateTime.UtcNow; message.Version++; chat.Revision++;
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        await publisher.PublishAsync(new(chatId, "messageEdited", messageId, actor.AdminId));
        return (await MessageDtosAsync(new[] { message }, ct))[0];
    }

    private async Task<ChatMessage> OwnMessageAsync(ChatActor actor, Guid chatId, Guid messageId, CancellationToken ct)
    {
        var message = await db.ChatMessages.SingleOrDefaultAsync(m => m.ChatId == chatId && m.Id == messageId, ct)
            ?? throw ChatException.Unavailable();
        if (message.AuthorAdminId != actor.AdminId) throw ChatException.Forbidden();
        return message;
    }

    public async Task DeleteAsync(ChatActor actor, Guid chatId, Guid messageId, CancellationToken ct)
    {
        await using var transaction = await ChatMutation.BeginAsync(db, ct);
        var chat = await access.ReadAsync(chatId, actor, ct);
        ChatAccessPolicy.EnsureWritable(chat);
        if (chat.Kind == ChatKinds.Assistant) throw ChatException.Forbidden();
        var message = await OwnMessageAsync(actor, chatId, messageId, ct);
        if (message.DeletedAt != null) { await transaction.CommitAsync(ct); return; }
        message.Text = null; message.DeletedAt = DateTime.UtcNow; message.Version++; chat.Revision++;
        foreach (var file in await db.ChatAttachments.Where(f => f.MessageId == messageId).ToListAsync(ct))
        { file.State = AttachmentStates.DeletePending; file.DeletedAt = DateTime.UtcNow; }
        chat.LastMessageAt = await db.ChatMessages.Where(m => m.ChatId == chatId && m.Id != messageId && m.DeletedAt == null)
            .MaxAsync(m => (DateTime?)m.CreatedAt, ct);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        await publisher.PublishAsync(new(chatId, "messageDeleted", messageId, actor.AdminId));
    }

    public async Task<ReadDto> ReadAsync(ChatActor actor, Guid chatId, string lastRead, CancellationToken ct)
    {
        await using var transaction = await ChatMutation.BeginAsync(db, ct);
        var chat = await access.ReadAsync(chatId, actor, ct);
        var sequence = Sequence(lastRead);
        if (sequence != 0 && !await db.ChatMessages.AnyAsync(m => m.ChatId == chatId && m.Sequence == sequence, ct))
            throw ChatException.Invalid("Сообщение не существует.");
        var state = await StateAsync(chatId, actor.AdminId, ct);
        var changed = sequence > state.LastReadSequence;
        if (changed) { state.LastReadSequence = sequence; chat.Revision++; }
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        if (changed) await publisher.PublishAsync(new(chatId, "readChanged", ActorAdminId: actor.AdminId));
        return new(Number(state.LastReadSequence), await db.ChatMessages.CountAsync(m => m.ChatId == chatId
            && m.AuthorAdminId != actor.AdminId && m.DeletedAt == null && m.Sequence > state.LastReadSequence, ct));
    }

    private async Task RecoverOwnerAsync(Chat chat, CancellationToken ct)
    {
        if (chat.Kind != ChatKinds.Group || chat.OwnerAdminId != null) return;
        chat.OwnerAdminId = await db.ChatMembers.Where(m => m.ChatId == chat.Id && m.LeftAt == null
            && access.ActiveAccounts.Any(a => a.AdminId == m.AdminId)).OrderBy(m => m.JoinedAt).ThenBy(m => m.AdminId)
            .Select(m => (int?)m.AdminId).FirstOrDefaultAsync(ct);
    }
}
