using Application.Interfaces;
using Domain.Chats;
using Microsoft.EntityFrameworkCore;

namespace Application.Chats;

public class ChatDeviceService(IDbContext db, ChatAccessPolicy access)
{
    public async Task RegisterAsync(ChatActor actor, Guid installationId, RegisterDeviceBody body, CancellationToken ct)
    {
        await using var transaction = await ChatMutation.BeginAsync(db, ct);
        await access.EnsureSessionAsync(actor, ct);
        if (installationId == Guid.Empty || body.Platform is not ("android" or "ios") || body.Provider != "fcm"
            || string.IsNullOrWhiteSpace(body.Token) || body.Token.Length > 4096)
            throw ChatException.Invalid("Некорректная регистрация устройства.");
        var byToken = await db.NotificationDevices.SingleOrDefaultAsync(d => d.Token == body.Token, ct);
        var device = await db.NotificationDevices.SingleOrDefaultAsync(d => d.InstallationId == installationId, ct);
        if (byToken != null && byToken.Id != device?.Id)
        {
            db.NotificationDevices.Remove(byToken);
            await db.SaveChangesAsync(ct);
        }
        if (device == null) { device = new NotificationDevice { InstallationId = installationId }; db.NotificationDevices.Add(device); }
        device.AdminId = actor.AdminId; device.Token = body.Token; device.Platform = body.Platform;
        device.TokenHash = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(body.Token)));
        device.Provider = "fcm"; device.IsEnabled = true; device.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
    }

    public async Task RevokeAsync(ChatActor actor, Guid installationId, CancellationToken ct)
    {
        await using var transaction = await ChatMutation.BeginAsync(db, ct);
        await access.EnsureSessionAsync(actor, ct);
        var device = await db.NotificationDevices.SingleOrDefaultAsync(d => d.InstallationId == installationId && d.AdminId == actor.AdminId, ct);
        if (device != null) { db.NotificationDevices.Remove(device); await db.SaveChangesAsync(ct); }
        await transaction.CommitAsync(ct);
    }
}
