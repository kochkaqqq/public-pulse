using System.Collections.Concurrent;
using Application.Interfaces;

namespace WebApi.Services;

// SignalR connections are registered per server process. Each connection is aborted
// server-side on revocation; reconnects are subject to the normal JWT state check.
public class AccountSessionRegistry : IAccountSessionRevoker
{
    private readonly ConcurrentDictionary<string, (int AdminId, Action Abort)> _connections = new();
    public void Add(string connectionId, int adminId, Action abort) => _connections[connectionId] = (adminId, abort);
    public void Remove(string connectionId) => _connections.TryRemove(connectionId, out _);
    public void Disconnect(int adminId)
    {
        foreach (var connection in _connections.Where(c => c.Value.AdminId == adminId))
            if (_connections.TryRemove(connection.Key, out var entry)) entry.Abort();
    }
}
