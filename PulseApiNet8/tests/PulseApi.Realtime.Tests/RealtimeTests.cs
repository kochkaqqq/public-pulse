using Application.Interfaces;
using Domain;
using Domain.DTO.Realtime;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.Http.Features;
using System.Security.Claims;
using WebApi.Hubs;
using WebApi.Services;
using Xunit;
using Db = Office.DataBase.ApplicationContext;

namespace PulseApi.Realtime.Tests;

public sealed class RealtimeFixture : IAsyncLifetime
{
    // A disposable local cluster only; never reads the application's configuration.
    private readonly string connection = $"Host=127.0.0.1;Port={int.Parse(Environment.GetEnvironmentVariable("PULSE_TEST_POSTGRES_PORT") ?? "55441")};Username=realtime_test;Database=realtime_test_{Guid.NewGuid():N}";
    public Db Open(IRealtimeNotifier? probe = null) => new(new DbContextOptionsBuilder<Db>().UseNpgsql(connection).Options, probe);

    public async Task InitializeAsync()
    {
        AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);
        await using var db = Open();
        await db.Database.EnsureCreatedAsync();
    }

    public async Task DisposeAsync()
    {
        await using var db = Open();
        await db.Database.EnsureDeletedAsync();
    }

    public async Task<int> Scenario()
    {
        await using var db = Open();
        var suffix = Guid.NewGuid().ToString("N");
        var exp = new Experience {
            Date = new DateTime(2026, 10, 28), Workers = new List<Worker>(),
            Request = new Request { Date = new DateTime(2026, 10, 28),
                Client = new Client { Name = suffix, CreatedDate = DateTime.Now },
                Manager = new Manager { Name = suffix } }
        };
        db.Experiences.Add(exp);
        await db.SaveChangesAsync();
        return exp.ExperienceId;
    }
}

public sealed class Probe : IRealtimeNotifier
{
    public List<EntityChangeEvent> Changes { get; } = new();
    public Func<Task>? OnNotification { get; set; }
    public async Task NotifyEntityChangeAsync(EntityChangeEvent change, CancellationToken cancellationToken = default)
    {
        Changes.Add(change);
        if (OnNotification != null) await OnNotification();
    }
    public async Task NotifyEntityChangesAsync(IEnumerable<EntityChangeEvent> changes, CancellationToken cancellationToken = default)
    {
        foreach (var change in changes) await NotifyEntityChangeAsync(change, cancellationToken);
    }
}

public class RealtimeTests(RealtimeFixture fixture) : IClassFixture<RealtimeFixture>
{
    [Theory]
    [InlineData("Worker", PulseHub.WorkerEventsGroup)]
    [InlineData("Admin", PulseHub.ManagerEventsGroup)]
    [InlineData("SuperAdmin", PulseHub.ManagerEventsGroup)]
    public async Task Authenticated_accounts_join_only_their_event_group_and_can_be_revoked(string role, string group)
    {
        await using var db = fixture.Open();
        var admin = new Admin { Login = Guid.NewGuid().ToString("N") };
        db.Admins.Add(admin);
        if (role == "Worker") db.Workers.Add(new Worker { Name = admin.Login, Admin = admin });
        await db.SaveChangesAsync();
        var context = new Caller(admin.AdminId, role);
        var groups = new GroupRecorder();
        var sessions = new AccountSessionRegistry();
        var hub = new PulseHub(sessions, db) { Context = context, Groups = groups };
        await hub.OnConnectedAsync();
        Assert.False(context.Aborted);
        Assert.Equal(group, Assert.Single(groups.Joined));
        sessions.Disconnect(admin.AdminId);
        Assert.True(context.Aborted);
        await hub.OnDisconnectedAsync(null);
    }

    [Fact]
    public async Task Commit_publishes_only_after_data_is_visible_to_other_connections()
    {
        var probe = new Probe();
        await using var db = fixture.Open(probe);
        await using var transaction = await db.Database.BeginTransactionAsync();
        var client = new Client { Name = "committed", CreatedDate = DateTime.Now };
        db.Clients.Add(client);
        await db.SaveChangesAsync();
        Assert.Empty(probe.Changes);
        var visible = false;
        probe.OnNotification = async () => {
            await using var reader = fixture.Open();
            visible = await reader.Clients.AnyAsync(c => c.ClientId == client.ClientId && c.Name == "committed");
        };
        await transaction.CommitAsync();
        Assert.True(visible);
        Assert.Single(probe.Changes);
        // Legacy callers flushing explicitly must not send a duplicate.
        await db.NotifyCommittedChangesAsync(default);
        Assert.Single(probe.Changes);
    }

    [Fact]
    public async Task Rollback_discards_events_and_does_not_leak_into_next_save()
    {
        var probe = new Probe();
        await using var db = fixture.Open(probe);
        await using (var transaction = await db.Database.BeginTransactionAsync())
        {
            db.Clients.Add(new Client { Name = "rolled-back", CreatedDate = DateTime.Now });
            await db.SaveChangesAsync();
            Assert.Empty(probe.Changes);
            await transaction.RollbackAsync();
        }
        db.ChangeTracker.Clear();
        var kept = new Client { Name = "kept", CreatedDate = DateTime.Now };
        db.Clients.Add(kept);
        await db.SaveChangesAsync();
        Assert.Equal(kept.ClientId, Assert.Single(probe.Changes).EntityId);
    }

    [Fact]
    public async Task Worker_assignment_only_and_removal_both_publish_experience_changes()
    {
        var id = await fixture.Scenario();
        var probe = new Probe();
        await using var db = fixture.Open(probe);
        var exp = await db.Experiences.Include(e => e.Workers).SingleAsync(e => e.ExperienceId == id);
        var worker = new Worker { Name = Guid.NewGuid().ToString("N") };
        db.Workers.Add(worker);
        await db.SaveChangesAsync();
        probe.Changes.Clear();
        exp.Workers.Add(worker);
        await db.SaveChangesAsync();
        Assert.Contains(probe.Changes, e => e.EntityType == "experiences");
        probe.Changes.Clear();
        exp.Workers.Remove(worker);
        await db.SaveChangesAsync();
        Assert.Contains(probe.Changes, e => e.EntityType == "experiences");
    }

    [Fact]
    public async Task Attachment_only_addition_and_removal_both_publish_request_changes()
    {
        var id = await fixture.Scenario();
        var probe = new Probe();
        await using var db = fixture.Open(probe);
        var exp = await db.Experiences.Include(e => e.Request).ThenInclude(r => r.Files).SingleAsync(e => e.ExperienceId == id);
        var file = new Document { Title = "attachment", FileLink = "test/file", Requests = new List<Request>() };
        exp.Request.Files ??= new List<Document>();
        exp.Request.Files.Add(file);
        await db.SaveChangesAsync();
        Assert.Contains(probe.Changes, e => e.EntityType == "requests");
        probe.Changes.Clear();
        exp.Request.Files.Remove(file);
        await db.SaveChangesAsync();
        Assert.Contains(probe.Changes, e => e.EntityType == "requests");
    }

    [Fact]
    public async Task Review_comment_only_and_media_description_only_publish_report_changes()
    {
        var id = await fixture.Scenario();
        await using var db = fixture.Open();
        var exp = await db.Experiences.SingleAsync(e => e.ExperienceId == id);
        var report = new Report { Experience = exp, Worker = new Worker { Name = Guid.NewGuid().ToString("N") },
            Date = DateTime.Now, UpdateOn = DateTime.Now, MediaIds = Array.Empty<string>() };
        report.MediaFiles.Add(new MediaFile { Name = Guid.NewGuid().ToString("N"), FileLink = "test/media" });
        report.ReportReview = new ReportReview { Comment = "original", CreatedAt = DateTime.UtcNow };
        db.Reports.Add(report);
        await db.SaveChangesAsync();
        var probe = new Probe();
        await using var edit = fixture.Open(probe);
        var review = await edit.ReportReviews.SingleAsync(r => r.ReportId == report.ReportId);
        review.Comment = "updated";
        await edit.SaveChangesAsync();
        Assert.Contains(probe.Changes, e => e.EntityType == "reports");
        probe.Changes.Clear();
        var media = await edit.MediaFiles.SingleAsync(m => m.Name == report.MediaFiles[0].Name);
        media.Description = "updated";
        await edit.SaveChangesAsync();
        Assert.Contains(probe.Changes, e => e.EntityType == "reports");
    }

    [Fact]
    public async Task Templates_messages_accounts_and_email_log_have_refresh_events()
    {
        var id = await fixture.Scenario();
        var probe = new Probe();
        await using var db = fixture.Open(probe);
        var template = new CheckListTemplate { Name = "template", Items = new() { new() { Name = "item" } } };
        db.CheckListTemplates.Add(template);
        db.ClientMessages.Add(new ClientMessage { FirstName = "Test", PhoneNumber = "123", Address = "Test", MessageText = "Test", CreatedAt = DateTime.Now });
        db.Admins.Add(new Admin { Login = Guid.NewGuid().ToString("N") });
        db.ExperienceEmailLogs.Add(new ExperienceEmailLog { ExperienceId = id, RecipientEmail = "test@example.invalid" });
        await db.SaveChangesAsync();
        foreach (var family in new[] { "checklist_templates", "client_messages", "accounts", "experiences" })
            Assert.Contains(probe.Changes, e => e.EntityType == family);
        probe.Changes.Clear();
        template.Items[0].Name = "changed item only";
        await db.SaveChangesAsync();
        Assert.Contains(probe.Changes, e => e.EntityType == "checklist_templates");
    }

    private sealed class GroupRecorder : IGroupManager
    {
        public List<string> Joined { get; } = new();
        public Task AddToGroupAsync(string connectionId, string groupName, CancellationToken cancellationToken = default)
        { Joined.Add(groupName); return Task.CompletedTask; }
        public Task RemoveFromGroupAsync(string connectionId, string groupName, CancellationToken cancellationToken = default)
            => Task.CompletedTask;
    }

    private sealed class Caller(int adminId, string role) : HubCallerContext
    {
        public bool Aborted { get; private set; }
        public override string ConnectionId { get; } = Guid.NewGuid().ToString("N");
        public override string? UserIdentifier => adminId.ToString();
        public override ClaimsPrincipal User { get; } = new(new ClaimsIdentity(new[] {
            new Claim("adminId", adminId.ToString()), new Claim("sessionVersion", "0"), new Claim(ClaimTypes.Role, role)
        }, "test"));
        public override IDictionary<object, object?> Items { get; } = new Dictionary<object, object?>();
        public override IFeatureCollection Features { get; } = new FeatureCollection();
        public override CancellationToken ConnectionAborted => CancellationToken.None;
        public override void Abort() => Aborted = true;
    }
}
