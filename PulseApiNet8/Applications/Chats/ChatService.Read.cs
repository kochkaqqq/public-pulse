using System.Globalization;
using System.Text;
using System.Text.Json;
using Application.Interfaces;
using Domain.Chats;
using Microsoft.EntityFrameworkCore;

namespace Application.Chats;

public partial class ChatService(IDbContext db, ChatAccessPolicy access, IChatEventPublisher publisher,
    Microsoft.Extensions.Options.IOptions<Application.AiAssistant.AssistantOptions>? assistantOptions = null)
{
    public static int Limit(int limit)
    {
        if (limit is < 1 or > 100) throw ChatException.Invalid("Размер страницы: от 1 до 100.");
        return limit;
    }

    public static long Sequence(string value)
    {
        if (!long.TryParse(value, NumberStyles.None, CultureInfo.InvariantCulture, out var result) || result < 0)
            throw ChatException.Invalid("Некорректный номер сообщения.");
        return result;
    }

    private static string Number(long value) => value.ToString(CultureInfo.InvariantCulture);
    private static DateTime Utc(DateTime value) => value.Kind == DateTimeKind.Unspecified
        ? DateTime.SpecifyKind(value, DateTimeKind.Utc) : value.ToUniversalTime();
    private static string Encode<T>(T value) => Convert.ToBase64String(JsonSerializer.SerializeToUtf8Bytes(value));
    private static T Decode<T>(string value)
    {
        try { return JsonSerializer.Deserialize<T>(Convert.FromBase64String(value)) ?? throw new FormatException(); }
        catch (Exception e) when (e is FormatException or JsonException or ArgumentException)
        { throw ChatException.Invalid("Некорректный курсор."); }
    }

    private record ChatCursor(DateTime At, Guid Id);
    public async Task<Page<ChatDto>> ListAsync(ChatActor actor, string? cursor, int limit, CancellationToken ct)
    {
        Limit(limit);
        await access.EnsureSessionAsync(actor, ct);
        // One idempotent general-chat creation also makes the room available to legacy accounts.
        if (!await db.Chats.AnyAsync(c => c.Kind == ChatKinds.General, ct))
            await ResolveAsync(actor, ChatKinds.General, null, ct);
        var query = access.Accessible(actor.AdminId).AsNoTracking().Where(c =>
            (c.Kind != ChatKinds.Experience && c.Kind != ChatKinds.ManagerTask) || c.Messages.Any());
        if (cursor != null)
        {
            var after = Decode<ChatCursor>(cursor);
            query = query.Where(c => (c.LastMessageAt ?? c.CreatedAt) < after.At
                || ((c.LastMessageAt ?? c.CreatedAt) == after.At && c.Id.CompareTo(after.Id) < 0));
        }
        var chats = await query.OrderByDescending(c => c.LastMessageAt ?? c.CreatedAt).ThenByDescending(c => c.Id)
            .Take(limit + 1).ToListAsync(ct);
        var more = chats.Count > limit;
        chats = chats.Take(limit).ToList();
        var items = await DtosAsync(chats, actor.AdminId, ct);
        return new(items, more ? Encode(new ChatCursor(chats[^1].LastMessageAt ?? chats[^1].CreatedAt, chats[^1].Id)) : null);
    }

    public async Task<ChatDto> GetAsync(ChatActor actor, Guid chatId, CancellationToken ct)
    {
        var chat = await access.ReadAsync(chatId, actor, ct);
        if (chat.Kind == ChatKinds.Group && chat.OwnerAdminId == null)
        {
            await using var transaction = await ChatMutation.BeginAsync(db, ct);
            chat = await access.ReadAsync(chatId, actor, ct);
            await RecoverOwnerAsync(chat, ct);
            if (chat.OwnerAdminId != null) { chat.Revision++; await db.SaveChangesAsync(ct); }
            await transaction.CommitAsync(ct);
            if (chat.OwnerAdminId != null) await publisher.PublishAsync(new(chat.Id, "metadataChanged", ActorAdminId: actor.AdminId));
        }
        return (await DtosAsync(new[] { chat }, actor.AdminId, ct))[0];
    }

    private async Task<IReadOnlyList<ChatDto>> DtosAsync(IReadOnlyCollection<Chat> chats, int adminId, CancellationToken ct)
    {
        if (chats.Count == 0) return Array.Empty<ChatDto>();
        var ids = chats.Select(c => c.Id).ToArray();
        var activeIds = access.ActiveAccounts.Select(a => a.AdminId);
        var management = access.ManagementIds;
        // Correlated SQL aggregates avoid loading histories or issuing a query for every chat.
        var facts = await db.Chats.AsNoTracking().Where(c => ids.Contains(c.Id)).Select(c => new {
            c.Id,
            Read = c.Members.Where(m => m.AdminId == adminId).Select(m => m.LastReadSequence).FirstOrDefault(),
            Muted = c.Members.Any(m => m.AdminId == adminId && m.IsMuted),
            Last = c.Messages.Where(m => m.DeletedAt == null).OrderByDescending(m => m.Sequence).FirstOrDefault(),
            Unread = c.Messages.Count(m => m.DeletedAt == null && m.AuthorAdminId != adminId
                && m.Sequence > c.Members.Where(s => s.AdminId == adminId).Select(s => s.LastReadSequence).FirstOrDefault()),
            Members = c.Kind == ChatKinds.General ? activeIds.Count()
                : c.Kind == ChatKinds.ManagerTask ? management.Count()
                : c.Kind == ChatKinds.Experience ? management.Count() + (c.ContextDeletedAt != null
                    ? c.FrozenWorkers.Count(m => activeIds.Contains(m.AdminId) && !management.Contains(m.AdminId))
                    : db.Experiences.IgnoreQueryFilters().Where(e => e.ExperienceId == c.ExperienceId)
                        .SelectMany(e => e.Workers).Count(w => w.AdminId != null && activeIds.Contains(w.AdminId.Value)
                            && !management.Contains(w.AdminId.Value)))
                : c.Members.Count(m => m.LeftAt == null && activeIds.Contains(m.AdminId))
        }).ToDictionaryAsync(x => x.Id, ct);
        var nameIds = chats.Where(c => c.Kind == ChatKinds.Direct)
            .Select(c => c.DirectAdminLowId == adminId ? c.DirectAdminHighId!.Value : c.DirectAdminLowId!.Value)
            .Select(id => (int?)id).Concat(facts.Values.Where(f => f.Last != null).Select(f => f.Last!.AuthorAdminId));
        var names = await access.NamesAsync(nameIds.Where(id => id.HasValue).Select(id => id!.Value), ct);
        return chats.Select(c => {
            var f = facts[c.Id];
            var peer = c.DirectAdminLowId == adminId ? c.DirectAdminHighId : c.DirectAdminLowId;
            var title = c.Kind switch {
                ChatKinds.Direct => names.GetValueOrDefault(peer ?? 0, "Пользователь"),
                ChatKinds.General => "Общий",
                ChatKinds.Assistant => "ИИ-помощник",
                ChatKinds.ManagerTask => $"Задание #{c.OriginEntityId}",
                ChatKinds.Experience => $"Выезд #{c.OriginEntityId}",
                _ => c.Title ?? "Группа"
            };
            var readOnly = c.ContextDeletedAt != null ? "contextDeleted"
                : c.Kind == ChatKinds.Group && c.OwnerAdminId == null ? "noActiveOwner" : null;
            var owner = c.Kind == ChatKinds.Group && c.OwnerAdminId == adminId;
            return new ChatDto(c.Id, c.Kind, title,
                c.OriginEntityId.HasValue ? new ContextDto(c.Kind, c.OriginEntityId.Value, c.ContextDeletedAt != null) : null,
                f.Last == null ? null : new MessagePreview(f.Last.Id, Number(f.Last.Sequence), f.Last.AuthorAdminId,
                    Preview(f.Last.Text), Utc(f.Last.CreatedAt), f.Last.AuthorKind),
                f.Unread, Number(f.Read), f.Muted, Number(c.Revision),
                new(readOnly == null, owner, c.Kind == ChatKinds.Group && !owner, owner),
                readOnly, Utc(c.CreatedAt), c.OwnerAdminId, f.Members);
        }).ToArray();
    }

    private static string Preview(string? text) => string.IsNullOrWhiteSpace(text) ? "Вложение"
        : string.Concat(text.EnumerateRunes().Take(160).Select(r => r.ToString()));

    public async Task<Page<ChatUser>> UsersAsync(ChatActor actor, string? search, string? cursor, int limit, CancellationToken ct)
    {
        Limit(limit);
        await access.EnsureSessionAsync(actor, ct);
        var after = cursor == null ? 0 : Decode<int>(cursor);
        var users = await access.Users().ToListAsync(ct);
        var items = users.Where(u => u.AdminId > after && (string.IsNullOrWhiteSpace(search)
                || u.DisplayName.Contains(search.Trim(), StringComparison.OrdinalIgnoreCase)))
            .OrderBy(u => u.AdminId).Take(limit + 1).ToArray();
        return new(items.Take(limit).ToArray(), items.Length > limit ? Encode(items[limit - 1].AdminId) : null);
    }

    public async Task<Page<MemberDto>> MembersAsync(ChatActor actor, Guid chatId, string? cursor, int limit, CancellationToken ct)
    {
        Limit(limit);
        var chat = await access.ReadAsync(chatId, actor, ct);
        var after = cursor == null ? 0 : Decode<int>(cursor);
        var ids = await access.RecipientIds(chat).Where(id => id > after).OrderBy(id => id).Take(limit + 1).ToArrayAsync(ct);
        var names = await access.NamesAsync(ids.Take(limit), ct);
        return new(ids.Take(limit).Select(id => new MemberDto(id, names[id], chat.OwnerAdminId == id)).ToArray(),
            ids.Length > limit ? Encode(ids[limit - 1]) : null);
    }

    public async Task<MessagePage> MessagesAsync(ChatActor actor, Guid chatId, string? before, string? after, int limit, CancellationToken ct)
    {
        Limit(limit);
        await access.ReadAsync(chatId, actor, ct);
        if (before != null && after != null) throw ChatException.Invalid("Выберите одну границу страницы.");
        var query = db.ChatMessages.AsNoTracking().Where(m => m.ChatId == chatId);
        if (before != null) { var n = Sequence(before); query = query.Where(m => m.Sequence < n); }
        if (after != null) { var n = Sequence(after); query = query.Where(m => m.Sequence > n); }
        var rows = await (after != null ? query.OrderBy(m => m.Sequence) : query.OrderByDescending(m => m.Sequence))
            .Take(limit).ToListAsync(ct);
        rows = rows.OrderBy(m => m.Sequence).ToList();
        var items = await MessageDtosAsync(rows, ct);
        var lo = rows.FirstOrDefault()?.Sequence;
        var hi = rows.LastOrDefault()?.Sequence;
        return new(items, lo.HasValue && await db.ChatMessages.AnyAsync(m => m.ChatId == chatId && m.Sequence < lo, ct),
            hi.HasValue && await db.ChatMessages.AnyAsync(m => m.ChatId == chatId && m.Sequence > hi, ct),
            lo.HasValue ? Number(lo.Value) : null, hi.HasValue ? Number(hi.Value) : null);
    }

    public async Task<MessageDto> MessageAsync(ChatActor actor, Guid chatId, Guid messageId, CancellationToken ct)
    {
        await access.ReadAsync(chatId, actor, ct);
        var message = await db.ChatMessages.AsNoTracking().SingleOrDefaultAsync(m => m.ChatId == chatId && m.Id == messageId, ct)
            ?? throw ChatException.Unavailable();
        return (await MessageDtosAsync(new[] { message }, ct))[0];
    }

    private async Task<IReadOnlyList<MessageDto>> MessageDtosAsync(IReadOnlyCollection<ChatMessage> rows, CancellationToken ct)
    {
        var ids = rows.Select(m => m.Id).ToArray();
        var replyIds = rows.Where(m => m.ReplyToMessageId.HasValue).Select(m => m.ReplyToMessageId!.Value).ToArray();
        var replies = await db.ChatMessages.AsNoTracking().Where(m => replyIds.Contains(m.Id)).ToDictionaryAsync(m => m.Id, ct);
        var files = await db.ChatAttachments.AsNoTracking().Where(f => f.MessageId != null && ids.Contains(f.MessageId.Value)
            && f.State == AttachmentStates.Attached).ToListAsync(ct);
        var names = await access.NamesAsync(rows.Select(m => m.AuthorAdminId).Concat(replies.Values.Select(m => m.AuthorAdminId))
            .Where(id => id.HasValue).Select(id => id!.Value), ct);
        AuthorDto Author(int? id) => id.HasValue ? new(id, names.GetValueOrDefault(id.Value, $"Пользователь #{id}"))
            : new(null, "ИИ-помощник", "assistant");
        return rows.Select(m => new MessageDto(m.Id, m.ChatId, Number(m.Sequence), m.ClientMessageId, Author(m.AuthorAdminId),
            m.DeletedAt != null ? null : m.Text,
            m.DeletedAt != null ? Array.Empty<AttachmentDto>() : files.Where(f => f.MessageId == m.Id)
                .Select(f => new AttachmentDto(f.Id, f.OriginalFileName, f.ContentType, f.Size)).ToArray(),
            m.ReplyToMessageId.HasValue && replies.TryGetValue(m.ReplyToMessageId.Value, out var reply)
                ? new ReplyDto(reply.Id, Number(reply.Sequence), Author(reply.AuthorAdminId),
                    reply.DeletedAt != null ? null : Preview(reply.Text), reply.DeletedAt != null) : null,
            Utc(m.CreatedAt), m.EditedAt.HasValue ? Utc(m.EditedAt.Value) : null,
            m.DeletedAt.HasValue ? Utc(m.DeletedAt.Value) : null, Number(m.Version), m.AssistantRunId, m.ReferencesJson == null ? null
                : JsonSerializer.Deserialize<Application.AiAssistant.AssistantReference[]>(m.ReferencesJson, Application.AiAssistant.AssistantJson.Options))).ToArray();
    }

    public async Task<Page<MemberDto>> ReadersAsync(ChatActor actor, Guid chatId, Guid messageId, string? cursor, int limit, CancellationToken ct)
    {
        Limit(limit);
        var chat = await access.ReadAsync(chatId, actor, ct);
        var msg = await db.ChatMessages.SingleOrDefaultAsync(m => m.ChatId == chatId && m.Id == messageId, ct)
            ?? throw ChatException.Unavailable();
        var after = cursor == null ? 0 : Decode<int>(cursor);
        var ids = await access.RecipientIds(chat).Where(id => id > after && db.ChatMembers.Any(m =>
            m.ChatId == chatId && m.AdminId == id && m.LastReadSequence >= msg.Sequence)).OrderBy(id => id).Take(limit + 1).ToArrayAsync(ct);
        var names = await access.NamesAsync(ids.Take(limit), ct);
        return new(ids.Take(limit).Select(id => new MemberDto(id, names[id], chat.OwnerAdminId == id)).ToArray(),
            ids.Length > limit ? Encode(ids[limit - 1]) : null);
    }
}
