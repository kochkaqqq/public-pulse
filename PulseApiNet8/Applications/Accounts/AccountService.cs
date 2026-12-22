using Application.Exceptions;
using Application.Interfaces;
using Domain;
using Microsoft.EntityFrameworkCore;

namespace Application.Accounts;

public class AccountService(IDbContext db, IPasswordHasher hasher, IAccountSessionRevoker sessions, IRealtimeNotifier? notifier = null,
    Application.Chats.ChatLifecycle? chats = null)
{
    private IQueryable<AccountDto> Accounts()
    {
        var workers = db.Workers.AsNoTracking().Select(w => new AccountDto {
            Type = "worker", Id = w.WorkerId, Name = w.Name, Description = w.Description,
            IsArchive = w.IsArchive, AdminId = w.AdminId, Login = w.Admin == null ? null : w.Admin.Login,
            IsActive = w.Admin == null ? null : (bool?)w.Admin.IsActive,
            ShiftSalary = (int?)w.ShiftSalary, HourSalary = (int?)w.HourSalary,
            IsProtected = w.Admin != null && w.Admin.AdminRoles.Any(r => r.Role.Name == "SuperAdmin") });
        var managers = db.Managers.AsNoTracking().Select(m => new AccountDto {
            Type = "manager", Id = m.ManagerId, Name = m.Name, Description = m.Description,
            IsArchive = m.IsArchive, AdminId = m.AdminId, Login = m.Admin == null ? null : m.Admin.Login,
            IsActive = m.Admin == null ? null : (bool?)m.Admin.IsActive, ShiftSalary = null, HourSalary = null,
            IsProtected = m.Admin != null && m.Admin.AdminRoles.Any(r => r.Role.Name == "SuperAdmin") });
        return workers.Concat(managers);
    }

    public async Task<AccountPage> ListAsync(GetAccountsQuery r, CancellationToken ct)
    {
        if (r.Type is not ("all" or "worker" or "manager") || r.Status is not ("all" or "active" or "archived")
            || r.Page < 1 || r.PageSize < 1 || r.PageSize > 100)
            throw new AccountValidationException("Некорректные параметры списка аккаунтов.");
        var query = Accounts();
        if (r.Type != "all") query = query.Where(a => a.Type == r.Type);
        if (r.Status != "all") query = query.Where(a => a.IsArchive == (r.Status == "archived"));
        if (!string.IsNullOrWhiteSpace(r.Search))
        {
            var search = r.Search.Trim().ToLower();
            query = query.Where(a => a.Name.ToLower().Contains(search) || a.Description.ToLower().Contains(search)
                || (a.Login != null && a.Login.ToLower().Contains(search)));
        }
        var count = await query.CountAsync(ct);
        var items = await query.OrderBy(a => a.Name).ThenBy(a => a.Type).ThenBy(a => a.Id)
            .Skip((r.Page - 1) * r.PageSize).Take(r.PageSize).ToListAsync(ct);
        return new(items, count);
    }

    public async Task<AccountDto> GetAsync(string type, int id, CancellationToken ct) =>
        await Accounts().FirstOrDefaultAsync(a => a.Type == type && a.Id == id, ct)
        ?? throw new NotFoundException("Account", id.ToString());

    public async Task<Admin> BuildManagerLoginAsync(string login, string password, CancellationToken ct)
    {
        login = ValidateLogin(login);
        ValidatePassword(password);
        if (await db.Admins.AnyAsync(a => a.Login == login, ct))
            throw new AccountConflictException("Этот логин уже используется.");
        var role = await db.Roles.FirstOrDefaultAsync(r => r.Name == "Admin", ct)
            ?? throw new AccountConflictException("Роль Admin не настроена.");
        var admin = new Admin { Login = login, PasswordHash = hasher.Hash(password) };
        admin.AdminRoles.Add(new AdminRole { Admin = admin, Role = role });
        return admin;
    }

    private async Task<Manager> EditableManagerAsync(int id, CancellationToken ct)
    {
        var manager = await db.Managers.Include(m => m.Admin).FirstOrDefaultAsync(m => m.ManagerId == id, ct)
            ?? throw new NotFoundException("Manager", id.ToString());
        await AccountRules.EnsureEditableAsync(db, manager.AdminId, manager.IsArchive, ct);
        return manager;
    }

    public async Task<AccountDto> CreateCredentialsAsync(int id, string login, string password, CancellationToken ct)
    {
        var manager = await EditableManagerAsync(id, ct);
        if (manager.AdminId.HasValue) throw new AccountConflictException("У менеджера уже есть учётная запись.");
        manager.Admin = await BuildManagerLoginAsync(login, password, ct);
        await db.SaveChangesAsync(ct);
        return await GetAsync("manager", id, ct);
    }

    public async Task<AccountDto> UpdateCredentialsAsync(int id, string login, string? password, CancellationToken ct)
    {
        await using var chatTransaction = await Application.Chats.ChatMutation.BeginAsync(db, ct);
        var manager = await EditableManagerAsync(id, ct);
        var admin = manager.Admin ?? throw new AccountConflictException("Сначала настройте вход менеджера.");
        login = ValidateLogin(login);
        if (await db.Admins.AnyAsync(a => a.Login == login && a.AdminId != admin.AdminId, ct))
            throw new AccountConflictException("Этот логин уже используется.");
        var changed = login != admin.Login || password != null;
        if (password != null) { ValidatePassword(password); admin.PasswordHash = hasher.Hash(password); }
        admin.Login = login;
        if (changed) await RevokeAsync(admin, ct);
        await db.SaveChangesAsync(ct);
        await chatTransaction.CommitAsync(ct);
        if (changed) sessions.Disconnect(admin.AdminId);
        if (changed && notifier != null)
            await notifier.NotifyEntityChangeAsync(new Domain.DTO.Realtime.EntityChangeEvent { EntityType = "managers", Action = "updated", EntityId = id }, ct);
        return await GetAsync("manager", id, ct);
    }

    public async Task<IReadOnlyList<LinkCandidate>> CandidatesAsync(CancellationToken ct) => await db.Admins
        .AsNoTracking().Where(a => a.IsActive && a.AdminRoles.Any(r => r.Role.Name == "Admin")
            && !a.AdminRoles.Any(r => r.Role.Name == "SuperAdmin" || r.Role.Name == "Worker")
            && !db.Managers.Any(m => m.AdminId == a.AdminId) && !db.Workers.Any(w => w.AdminId == a.AdminId))
        .OrderBy(a => a.Login).Select(a => new LinkCandidate(a.AdminId, a.Login)).ToListAsync(ct);

    public async Task<AccountDto> LinkAsync(int id, int adminId, CancellationToken ct)
    {
        await using var chatTransaction = await Application.Chats.ChatMutation.BeginAsync(db, ct);
        var manager = await EditableManagerAsync(id, ct);
        if (manager.AdminId.HasValue) throw new AccountConflictException("У менеджера уже есть учётная запись.");
        if (!(await CandidatesAsync(ct)).Any(a => a.AdminId == adminId))
            throw new AccountConflictException("Эту учётную запись нельзя связать с менеджером.");
        manager.AdminId = adminId;
        await db.SaveChangesAsync(ct);
        await chatTransaction.CommitAsync(ct);
        if (chats != null) await chats.AccountChangedAsync(adminId);
        return await GetAsync("manager", id, ct);
    }

    public async Task ArchiveAsync(string type, int id, CancellationToken ct)
    {
        await using var chatTransaction = await Application.Chats.ChatMutation.BeginAsync(db, ct);
        int? adminId;
        if (type == "worker")
        {
            var worker = await db.Workers.FirstOrDefaultAsync(w => w.WorkerId == id, ct)
                ?? throw new NotFoundException("Worker", id.ToString());
            await AccountRules.EnsureEditableAsync(db, worker.AdminId, false, ct);
            adminId = worker.AdminId;
            worker.IsArchive = true;
        }
        else
        {
            var manager = await db.Managers.FirstOrDefaultAsync(m => m.ManagerId == id, ct)
                ?? throw new NotFoundException("Manager", id.ToString());
            await AccountRules.EnsureEditableAsync(db, manager.AdminId, false, ct);
            adminId = manager.AdminId;
            manager.IsArchive = true;
        }
        if (adminId.HasValue)
        {
            // Also reject ambiguous legacy links before disabling a shared identity.
            var links = await db.Workers.CountAsync(w => w.AdminId == adminId, ct)
                + await db.Managers.CountAsync(m => m.AdminId == adminId, ct);
            if (links != 1) throw new AccountConflictException("У входа несколько связанных карточек. Сначала исправьте привязки.");
            var admin = await db.Admins.SingleAsync(a => a.AdminId == adminId, ct);
            if (admin.IsActive) { admin.IsActive = false; await RevokeAsync(admin, ct); }
        }
        if (adminId.HasValue && chats != null) await chats.DisabledAsync(adminId.Value, ct);
        await db.SaveChangesAsync(ct);
        await chatTransaction.CommitAsync(ct);
        if (adminId.HasValue) sessions.Disconnect(adminId.Value);
        if (adminId.HasValue && chats != null) await chats.AccountChangedAsync(adminId.Value);
    }

    private async Task RevokeAsync(Admin admin, CancellationToken ct)
    {
        admin.SessionVersion++;
        var tokens = await db.RefreshTokens.Where(t => t.AdminId == admin.AdminId && !t.IsRevoked).ToListAsync(ct);
        foreach (var token in tokens) { token.IsRevoked = true; token.RevokedAt = DateTime.UtcNow; }
    }

    private static string ValidateLogin(string login)
    {
        if (string.IsNullOrWhiteSpace(login) || login.Trim().Length > 64)
            throw new AccountValidationException("Укажите логин длиной от 1 до 64 символов.");
        return login.Trim();
    }
    private static void ValidatePassword(string password)
    {
        if (string.IsNullOrWhiteSpace(password) || password.Length < 8 || password.Length > 128)
            throw new AccountValidationException("Пароль должен содержать от 8 до 128 символов.");
    }
}
