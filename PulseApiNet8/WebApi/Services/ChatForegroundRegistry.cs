using System.Collections.Concurrent;

namespace WebApi.Services;

public sealed class ChatForegroundRegistry
{
    private record Entry(int AdminId, Guid InstallationId, Guid ChatId, DateTime ExpiresAt);
    private readonly ConcurrentDictionary<string, Entry> entries = new();
    public void Set(string connectionId, int adminId, Guid installationId, Guid? chatId, int ttl)
    {
        if (chatId == null) { Remove(connectionId); return; }
        entries[connectionId] = new(adminId, installationId, chatId.Value, DateTime.UtcNow.AddSeconds(Math.Clamp(ttl, 10, 120)));
    }
    public bool IsActive(int adminId, Guid installationId, Guid chatId)
    {
        var now = DateTime.UtcNow;
        foreach (var entry in entries)
            if (entry.Value.ExpiresAt <= now) entries.TryRemove(entry.Key, out _);
        return entries.Values.Any(e => e.AdminId == adminId && e.InstallationId == installationId && e.ChatId == chatId && e.ExpiresAt > now);
    }
    public void Remove(string connectionId) => entries.TryRemove(connectionId, out _);
}
