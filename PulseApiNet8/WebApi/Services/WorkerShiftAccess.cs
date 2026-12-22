using Application.Exceptions;
using Application.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace WebApi.Services;

public sealed class WorkerShiftAccess(IDbContext db, IHttpContextAccessor httpContextAccessor) : IWorkerShiftAccess
{
    public async Task<int?> EnsureAccessAsync(int experienceId, int? workerId, CancellationToken cancellationToken)
    {
        if (experienceId <= 0 || workerId is <= 0)
            throw new ArgumentException("Идентификаторы должны быть положительными.");
        var user = httpContextAccessor.HttpContext?.User;
        if (user?.Identity?.IsAuthenticated != true)
            throw new UnauthorizedAccessException();

        var hasAdminId = int.TryParse(user.FindFirst("adminId")?.Value, out var adminId);
        var isManagement = user.IsInRole("Admin") || user.IsInRole("SuperAdmin") || user.IsInRole("Manager");
        // A manager profile grants shift access regardless of the account's role names.
        if (!isManagement && hasAdminId)
            isManagement = await db.Managers.AnyAsync(m => m.AdminId == adminId && !m.IsArchive, cancellationToken);
        if (isManagement)
        {
            if (!await db.Experiences.AnyAsync(e => e.ExperienceId == experienceId, cancellationToken))
                throw new NotFoundException("Experience", experienceId.ToString());
            if (workerId.HasValue && !await db.Workers.Where(w => !w.IsArchive).AnyAsync(w => w.WorkerId == workerId, cancellationToken))
                throw new NotFoundException("Worker", workerId.Value.ToString());
            return workerId;
        }

        if (!user.IsInRole("Worker") || !hasAdminId)
            throw new NoAccessException("Нет доступа к смене работника.");
        var ownWorkerId = await db.Workers.Where(w => !w.IsArchive).Where(w => w.AdminId == adminId)
            .Select(w => (int?)w.WorkerId).SingleOrDefaultAsync(cancellationToken);
        if (!ownWorkerId.HasValue || (workerId.HasValue && workerId != ownWorkerId)
            || !await db.Experiences.AnyAsync(e => e.ExperienceId == experienceId
                && e.Workers.Any(w => w.WorkerId == ownWorkerId.Value), cancellationToken))
            throw new NoAccessException("Нет доступа к смене работника.");
        return ownWorkerId;
    }
}
