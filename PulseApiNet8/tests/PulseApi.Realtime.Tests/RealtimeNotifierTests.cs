using Domain.DTO.Realtime;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Logging.Abstractions;
using WebApi.Hubs;
using WebApi.Services;
using Xunit;

namespace PulseApi.Realtime.Tests;

public class RealtimeNotifierTests
{
    [Fact]
    public async Task Workers_receive_only_coarse_events_without_manager_metadata()
    {
        var hub = new RecordingHub();
        var http = new DefaultHttpContext();
        http.Request.Headers["X-SignalR-Connection-Id"] = "initiator";
        var notifier = new RealtimeNotifier(hub, new HttpContextAccessor { HttpContext = http }, NullLogger<RealtimeNotifier>.Instance);
        await notifier.NotifyEntityChangeAsync(new EntityChangeEvent { EntityType = "reports", Action = "deleted",
            EntityId = 41, WorkerId = 17, ClientId = 5, RequestId = 9, Date = "2026-10-28" });
        var manager = Assert.Single(hub.ClientsForGroup(PulseHub.ManagerEventsGroup));
        Assert.Equal(41, manager.EntityId);
        Assert.Equal("initiator", manager.InitiatorConnectionId);
        var worker = Assert.Single(hub.ClientsForGroup(PulseHub.WorkerEventsGroup));
        Assert.Equal("reports", worker.EntityType);
        Assert.Equal("updated", worker.Action);
        Assert.Null(worker.EntityId);
        Assert.Null(worker.WorkerId);
        Assert.Null(worker.ClientId);
        Assert.Null(worker.RequestId);
        Assert.Null(worker.Date);
        Assert.Null(worker.InitiatorConnectionId);
    }

    [Theory]
    [InlineData("accounts")]
    [InlineData("manager_tasks")]
    [InlineData("client_messages")]
    [InlineData("checklist_templates")]
    public async Task Manager_only_families_are_not_sent_to_workers(string family)
    {
        var hub = new RecordingHub();
        var notifier = new RealtimeNotifier(hub, new HttpContextAccessor(), NullLogger<RealtimeNotifier>.Instance);
        await notifier.NotifyEntityChangeAsync(new EntityChangeEvent { EntityType = family, Action = "updated", EntityId = 1 });
        Assert.Single(hub.ClientsForGroup(PulseHub.ManagerEventsGroup));
        Assert.Empty(hub.ClientsForGroup(PulseHub.WorkerEventsGroup));
    }

    private sealed class RecordingClient : IPulseHubClient
    {
        public List<EntityChangeEvent> Events { get; } = new();
        public Task ReceiveEntityChange(EntityChangeEvent changeEvent) { Events.Add(changeEvent); return Task.CompletedTask; }
    }

    private sealed class RecordingHub : IHubContext<PulseHub, IPulseHubClient>, IHubClients<IPulseHubClient>
    {
        private readonly Dictionary<string, RecordingClient> groups = new();
        public List<EntityChangeEvent> ClientsForGroup(string group) => groups.TryGetValue(group, out var client) ? client.Events : new();
        IHubClients<IPulseHubClient> IHubContext<PulseHub, IPulseHubClient>.Clients => this;
        IGroupManager IHubContext<PulseHub, IPulseHubClient>.Groups => throw new NotSupportedException();
        public IPulseHubClient Group(string groupName)
        {
            if (!groups.TryGetValue(groupName, out var client)) groups[groupName] = client = new RecordingClient();
            return client;
        }
        // Using All would expose manager metadata to worker sessions.
        public IPulseHubClient All => throw new InvalidOperationException("Global broadcasts are forbidden");
        public IPulseHubClient AllExcept(IReadOnlyList<string> excludedConnectionIds) => throw new NotSupportedException();
        public IPulseHubClient Client(string connectionId) => throw new NotSupportedException();
        public IPulseHubClient Clients(IReadOnlyList<string> connectionIds) => throw new NotSupportedException();
        public IPulseHubClient GroupExcept(string groupName, IReadOnlyList<string> excludedConnectionIds) => throw new NotSupportedException();
        public IPulseHubClient Groups(IReadOnlyList<string> groupNames) => throw new NotSupportedException();
        public IPulseHubClient User(string userId) => throw new NotSupportedException();
        public IPulseHubClient Users(IReadOnlyList<string> userIds) => throw new NotSupportedException();
    }
}
