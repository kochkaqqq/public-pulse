using Application.Chats;
using Application.Interfaces;
using Domain;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using WebApi.Hubs;
using WebApi.Services;
using Xunit;

namespace PulseApi.Realtime.Tests;

public class ChatDeliveryTests(RealtimeFixture fixture) : IClassFixture<RealtimeFixture>
{
    private sealed class Silent : IChatEventPublisher { public Task PublishAsync(ChatChange c) => Task.CompletedTask; }
    private sealed class Lifetime : IHostApplicationLifetime
    {
        public CancellationToken ApplicationStarted => default;
        public CancellationToken ApplicationStopping => default;
        public CancellationToken ApplicationStopped => default;
        public void StopApplication() { }
    }
    private sealed class Push : IFirebaseNotificationService
    {
        public System.Collections.Concurrent.ConcurrentBag<string> Tokens { get; } = new();
        public bool Fail { get; set; }
        public Task SendNotificationAsync(string token, string title, string body, Dictionary<string, string>? data = null, CancellationToken ct = default)
        { Tokens.Add(token); return Fail ? Task.FromException(new IOException("test transport failure")) : Task.CompletedTask; }
    }
    private sealed class Hub : IHubContext<PulseHub>, IHubClients, IClientProxy
    {
        public System.Collections.Concurrent.ConcurrentBag<string> GroupsSent { get; } = new();
        public bool Fail { get; set; }
        IHubClients IHubContext<PulseHub>.Clients => this;
        IGroupManager IHubContext<PulseHub>.Groups => throw new NotSupportedException();
        public IClientProxy All => throw new InvalidOperationException("Global broadcast forbidden");
        public IClientProxy Group(string groupName) { GroupsSent.Add(groupName); return this; }
        public Task SendCoreAsync(string method, object?[] args, CancellationToken cancellationToken = default)
            => Fail ? Task.FromException(new IOException("test transport failure")) : Task.CompletedTask;
        public IClientProxy AllExcept(IReadOnlyList<string> ids) => throw new NotSupportedException();
        public IClientProxy Client(string id) => throw new NotSupportedException();
        public IClientProxy Clients(IReadOnlyList<string> ids) => throw new NotSupportedException();
        public IClientProxy GroupExcept(string name, IReadOnlyList<string> ids) => throw new NotSupportedException();
        public IClientProxy Groups(IReadOnlyList<string> names) => throw new NotSupportedException();
        public IClientProxy User(string id) => throw new NotSupportedException();
        public IClientProxy Users(IReadOnlyList<string> ids) => throw new NotSupportedException();
    }

    [Fact]
    public async Task Private_events_only_target_participants_and_push_respects_device_foreground_and_mute()
    {
        await using var db = fixture.Open();
        var a = new Admin { Login = Guid.NewGuid().ToString("N") }; var b = new Admin { Login = Guid.NewGuid().ToString("N") };
        var outsider = new Admin { Login = Guid.NewGuid().ToString("N") };
        db.Admins.AddRange(a, b, outsider); await db.SaveChangesAsync();
        var access = new ChatAccessPolicy(db); var chats = new ChatService(db, access, new Silent());
        var chat = (await chats.ResolveAsync(new(a.AdminId, 0), "direct", b.AdminId, default)).Value;
        var devices = new ChatDeviceService(db, access);
        var open = Guid.NewGuid(); var closed = Guid.NewGuid();
        await devices.RegisterAsync(new(b.AdminId, 0), open, new("android", "fcm", "open"), default);
        await devices.RegisterAsync(new(b.AdminId, 0), closed, new("android", "fcm", "closed"), default);
        var msg = (await chats.SendAsync(new(a.AdminId, 0), chat.Id, new(Guid.NewGuid(), "Тест", null, null), default)).Value;
        var hub = new Hub(); var push = new Push(); var foreground = new ChatForegroundRegistry();
        foreground.Set("connection", b.AdminId, open, chat.Id, 60);
        var publisher = new ChatEventPublisher(db, access, hub, foreground,
            Options.Create(new ChatOptions { DeliveryEnabled = true }), new Lifetime(), NullLogger<ChatEventPublisher>.Instance, push);
        await publisher.PublishAsync(new(chat.Id, "messageCreated", msg.Id, a.AdminId));
        Assert.Equal(new[] { "closed" }, push.Tokens.ToArray());
        Assert.All(hub.GroupsSent, g => Assert.Contains(g, new[] { PulseHub.UserGroup(a.AdminId), PulseHub.UserGroup(b.AdminId) }));
        await chats.PreferencesAsync(new(b.AdminId, 0), chat.Id, true, default);
        push.Tokens.Clear();
        await publisher.PublishAsync(new(chat.Id, "messageCreated", msg.Id, a.AdminId));
        Assert.Empty(push.Tokens);
    }

    [Fact]
    public async Task Signalr_and_push_failures_do_not_fail_accepted_message_or_skip_other_channel()
    {
        await using var db = fixture.Open();
        var a = new Admin { Login = Guid.NewGuid().ToString("N") }; var b = new Admin { Login = Guid.NewGuid().ToString("N") };
        db.Admins.AddRange(a, b); await db.SaveChangesAsync();
        var access = new ChatAccessPolicy(db); var silent = new ChatService(db, access, new Silent());
        var chat = (await silent.ResolveAsync(new(a.AdminId, 0), "direct", b.AdminId, default)).Value;
        await new ChatDeviceService(db, access).RegisterAsync(new(b.AdminId, 0), Guid.NewGuid(), new("android", "fcm", "failed"), default);
        var push = new Push { Fail = true };
        var publisher = new ChatEventPublisher(db, access, new Hub { Fail = true }, new(), Options.Create(new ChatOptions { DeliveryEnabled = true }),
            new Lifetime(), NullLogger<ChatEventPublisher>.Instance, push);
        var service = new ChatService(db, access, publisher);
        var result = await service.SendAsync(new(a.AdminId, 0), chat.Id, new(Guid.NewGuid(), "Принято", null, null), default);
        Assert.True(result.Created); Assert.Single(push.Tokens);
        Assert.Equal("Принято", (await service.MessageAsync(new(b.AdminId, 0), chat.Id, result.Value.Id, default)).Text);
    }

    [Fact]
    public async Task Assistant_with_no_account_id_pushes_only_to_its_owner()
    {
        await using var db = fixture.Open();
        var owner = new Admin { Login = Guid.NewGuid().ToString("N") }; var outsider = new Admin { Login = Guid.NewGuid().ToString("N") };
        db.Admins.AddRange(owner, outsider); await db.SaveChangesAsync();
        var access = new ChatAccessPolicy(db); var settings = Options.Create(new Application.AiAssistant.AssistantOptions { Enabled = true });
        var chats = new ChatService(db, access, new Silent(), settings);
        var actor = new ChatActor(owner.AdminId, 0);
        var chat = (await chats.ResolveAsync(actor, "assistant", null, default)).Value;
        var devices = new ChatDeviceService(db, access);
        await devices.RegisterAsync(actor, Guid.NewGuid(), new("android", "fcm", "assistant-owner"), default);
        await devices.RegisterAsync(new(outsider.AdminId, 0), Guid.NewGuid(), new("android", "fcm", "assistant-outsider"), default);
        await chats.SendAsync(actor, chat.Id, new(Guid.NewGuid(), "вопрос", null, null), default);
        var hub = new Hub(); var push = new Push();
        var publisher = new ChatEventPublisher(db, access, hub, new(), Options.Create(new ChatOptions { DeliveryEnabled = true }), new Lifetime(), NullLogger<ChatEventPublisher>.Instance, push);
        var runs = new Application.AiAssistant.Commands.AssistantRunCommandHandlers(db, access, publisher, settings, TimeProvider.System);
        var lease = (await runs.Handle(new Application.AiAssistant.Commands.ClaimAssistantRunCommand(), default))!;
        await runs.Handle(new Application.AiAssistant.Commands.FinishAssistantRunCommand(lease, new("Ответ", [], 0, 0, 1, 1), null), default);
        Assert.Equal(new[] { "assistant-owner" }, push.Tokens.ToArray());
        Assert.All(hub.GroupsSent, group => Assert.Equal(PulseHub.UserGroup(owner.AdminId), group));
    }
}
