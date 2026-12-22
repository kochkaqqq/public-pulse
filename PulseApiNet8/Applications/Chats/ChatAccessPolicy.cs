using Application.Interfaces;
using Domain.Chats;
using Microsoft.EntityFrameworkCore;

namespace Application.Chats;

public class ChatAccessPolicy(IDbContext db)
{
    public IQueryable<Domain.Admin> ActiveAccounts => db.Admins.Where(a => a.IsActive
        && !db.Workers.IgnoreQueryFilters().Any(w => w.AdminId == a.AdminId && w.IsArchive)
        && !db.Managers.IgnoreQueryFilters().Any(m => m.AdminId == a.AdminId && m.IsArchive));

    public IQueryable<int> ManagementIds => ActiveAccounts.Where(a => a.AdminRoles.Any(r =>
        r.Role.Name == "Admin" || r.Role.Name == "SuperAdmin" || r.Role.Name == "Manager")
        || db.Managers.Any(m => m.AdminId == a.AdminId && !m.IsArchive)).Select(a => a.AdminId);

    public async Task EnsureSessionAsync(ChatActor actor, CancellationToken ct)
    {
        if (!await ActiveAccounts.AnyAsync(a => a.AdminId == actor.AdminId && a.SessionVersion == actor.SessionVersion, ct))
            throw new ChatException(401, "session_invalid", "Сеанс завершён.");
    }

    public IQueryable<Chat> Accessible(int adminId) => db.Chats.Where(c =>
        ActiveAccounts.Any(a => a.AdminId == adminId) && (
        c.Kind == ChatKinds.General
        || (c.Kind == ChatKinds.Assistant && c.OwnerAdminId == adminId)
        || ((c.Kind == ChatKinds.Direct || c.Kind == ChatKinds.Group)
            && c.Members.Any(m => m.AdminId == adminId && m.LeftAt == null))
        || (c.Kind == ChatKinds.ManagerTask && ManagementIds.Contains(adminId))
        || (c.Kind == ChatKinds.Experience && (ManagementIds.Contains(adminId)
            || (c.ContextDeletedAt != null && c.FrozenWorkers.Any(m => m.AdminId == adminId))
            || (c.ContextDeletedAt == null && db.Experiences.IgnoreQueryFilters().Any(e => e.ExperienceId == c.ExperienceId
                && e.Workers.Any(w => w.AdminId == adminId && !w.IsArchive)))))));

    public IQueryable<int> RecipientIds(Chat chat) => ActiveAccounts.Where(a =>
        chat.Kind == ChatKinds.General
        || (chat.Kind == ChatKinds.Assistant && chat.OwnerAdminId == a.AdminId)
        || ((chat.Kind == ChatKinds.Direct || chat.Kind == ChatKinds.Group)
            && db.ChatMembers.Any(m => m.ChatId == chat.Id && m.AdminId == a.AdminId && m.LeftAt == null))
        || (chat.Kind == ChatKinds.ManagerTask && ManagementIds.Contains(a.AdminId))
        || (chat.Kind == ChatKinds.Experience && (ManagementIds.Contains(a.AdminId)
            || (chat.ContextDeletedAt != null && db.ChatFrozenWorkerMembers.Any(m => m.ChatId == chat.Id && m.AdminId == a.AdminId))
            || (chat.ContextDeletedAt == null && db.Experiences.IgnoreQueryFilters().Any(e => e.ExperienceId == chat.ExperienceId
                && e.Workers.Any(w => w.AdminId == a.AdminId && !w.IsArchive))))))
        .Select(a => a.AdminId);

    public async Task<Chat> ReadAsync(Guid id, ChatActor actor, CancellationToken ct)
    {
        await EnsureSessionAsync(actor, ct);
        return await Accessible(actor.AdminId).SingleOrDefaultAsync(c => c.Id == id, ct) ?? throw ChatException.Unavailable();
    }

    public static void EnsureWritable(Chat c)
    {
        if (c.ContextDeletedAt != null || (c.Kind == ChatKinds.Group && c.OwnerAdminId == null))
            throw new ChatException(409, "chat_read_only", "Чат доступен только для чтения.");
    }

    public static void EnsureOwner(Chat c, int adminId)
    {
        if (c.Kind != ChatKinds.Group || c.OwnerAdminId != adminId) throw ChatException.Forbidden();
    }

    public IQueryable<ChatUser> Users() => ActiveAccounts.Select(a => new ChatUser(a.AdminId,
        db.Managers.IgnoreQueryFilters().Where(m => m.AdminId == a.AdminId).Select(m => m.Name).FirstOrDefault()
        ?? db.Workers.IgnoreQueryFilters().Where(w => w.AdminId == a.AdminId).Select(w => w.Name).FirstOrDefault()
        ?? ("Пользователь #" + a.AdminId), ManagementIds.Contains(a.AdminId)));

    public async Task<Dictionary<int, string>> NamesAsync(IEnumerable<int> ids, CancellationToken ct)
    {
        var keys = ids.Distinct().ToArray();
        return await db.Admins.Where(a => keys.Contains(a.AdminId)).Select(a => new {
            a.AdminId, Name = db.Managers.IgnoreQueryFilters().Where(m => m.AdminId == a.AdminId).Select(m => m.Name).FirstOrDefault()
                ?? db.Workers.IgnoreQueryFilters().Where(w => w.AdminId == a.AdminId).Select(w => w.Name).FirstOrDefault()
                ?? ("Пользователь #" + a.AdminId)
        }).ToDictionaryAsync(a => a.AdminId, a => a.Name, ct);
    }
}
