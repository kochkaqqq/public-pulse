using Application.Exceptions;
using Application.Interfaces;
using Domain;
using Microsoft.EntityFrameworkCore;

namespace Application.Accounts;

public class AccountValidationException(string message) : Exception(message);
public class AccountConflictException(string message) : Exception(message);

public static class AccountRules
{
    public static void ValidateProfile(string? name, string? description, int? shift = null, int? hour = null)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Trim().Length > 128)
            throw new AccountValidationException("Укажите имя длиной от 1 до 128 символов.");
        if (description?.Length > 256)
            throw new AccountValidationException("Описание не должно превышать 256 символов.");
        if (shift < 0 || hour < 0)
            throw new AccountValidationException("Ставка не может быть отрицательной.");
    }

    public static async Task EnsureEditableAsync(IDbContext db, int? adminId, bool archived, CancellationToken ct)
    {
        if (archived) throw new AccountConflictException("Удалённый аккаунт доступен только для чтения.");
        if (adminId.HasValue && await db.AdminRoles.AnyAsync(
            r => r.AdminId == adminId && r.Role.Name == "SuperAdmin", ct))
            throw new NoAccessException("Аккаунт главного менеджера нельзя изменять в этом разделе.");
    }

    // Validate the whole set before modifying any relationship. An archived member
    // is eligible only when that exact relationship already exists.
    public static async Task<List<Worker>> ResolveWorkersAsync(IDbContext db, IEnumerable<int> ids,
        IEnumerable<int>? retained, CancellationToken ct)
    {
        var requested = ids.Distinct().ToArray();
        var existing = retained?.ToHashSet() ?? new HashSet<int>();
        var workers = await db.Workers.Where(w => requested.Contains(w.WorkerId)).ToListAsync(ct);
        if (workers.Count != requested.Length || workers.Any(w => w.IsArchive && !existing.Contains(w.WorkerId)))
            throw new AccountValidationException("Нельзя назначить удалённого или несуществующего сотрудника. Обновите список сотрудников.");
        return workers;
    }

    public static async Task<Manager> ResolveManagerAsync(IDbContext db, int id, int? retained, CancellationToken ct)
    {
        var manager = await db.Managers.FirstOrDefaultAsync(m => m.ManagerId == id, ct);
        if (manager == null || (manager.IsArchive && retained != id))
            throw new AccountValidationException("Нельзя назначить удалённого или несуществующего менеджера. Обновите список менеджеров.");
        return manager;
    }
}
