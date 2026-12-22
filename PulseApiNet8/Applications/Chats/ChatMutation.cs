using Application.Interfaces;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace Application.Chats;

// A short PostgreSQL transaction lock serializes chat writes and their ACL sources.
// No network calls are made under this lock. It also handles chats not yet created.
public static class ChatMutation
{
    public static async Task<IDbContextTransaction> BeginAsync(IDbContext db, CancellationToken ct)
    {
        var transaction = await db.Database.BeginTransactionAsync(ct);
        try
        {
            await db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(734821601)", ct);
            return transaction;
        }
        catch { await transaction.DisposeAsync(); throw; }
    }
}
