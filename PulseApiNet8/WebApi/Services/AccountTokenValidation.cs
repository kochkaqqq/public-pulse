using System.Security.Claims;
using Application.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace WebApi.Services;

public static class AccountTokenValidation
{
    public static async Task<bool> IsValidAsync(IDbContext db, ClaimsPrincipal? principal, CancellationToken ct)
    {
        if (!int.TryParse(principal?.FindFirst("adminId")?.Value, out var id)) return false;
        var versionClaim = principal?.FindFirst("sessionVersion")?.Value;
        var version = versionClaim == null ? 0 : int.TryParse(versionClaim, out var parsed) ? parsed : -1;
        return await db.Admins.AsNoTracking().AnyAsync(a => a.AdminId == id && a.IsActive && a.SessionVersion == version, ct)
            && !await db.Workers.AnyAsync(w => w.AdminId == id && w.IsArchive, ct)
            && !await db.Managers.AnyAsync(m => m.AdminId == id && m.IsArchive, ct);
    }
}
