using Application.Chats;
using Application.Experiences.Commands.DeleteExperience;
using Application.Experiences.Commands.UpdateExperience;
using Domain;
using Domain.Chats;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Office.DataBase;
using Xunit;

namespace PulseApi.Realtime.Tests;

public class ChatTests(RealtimeFixture fixture) : IClassFixture<RealtimeFixture>
{
    private sealed class Events : IChatEventPublisher
    {
        public List<ChatChange> Changes { get; } = new();
        public Task PublishAsync(ChatChange change) { Changes.Add(change); return Task.CompletedTask; }
    }
    private static ChatService Service(ApplicationContext db, IChatEventPublisher? events = null)
        => new(db, new(db), events ?? new Events());
    private static ChatActor Actor(int id) => new(id, 0);
    private static SendMessageBody Text(string text, Guid? key = null) => new(key ?? Guid.NewGuid(), text, null, null);

    private record Scene(int Manager, int Worker, int Other, int Outsider, int ExperienceId, int TaskId);
    private async Task<Scene> Seed()
    {
        await using var db = fixture.Open();
        var role = await db.Roles.FirstOrDefaultAsync(r => r.Name == "Manager") ?? new Role { Name = "Manager" };
        var admin = new Admin { Login = Guid.NewGuid().ToString("N"), AdminRoles = new List<AdminRole> { new() { Role = role } } };
        var a = new Admin { Login = Guid.NewGuid().ToString("N") };
        var b = new Admin { Login = Guid.NewGuid().ToString("N") };
        var outsider = new Admin { Login = Guid.NewGuid().ToString("N") };
        var manager = new Manager { Name = "Менеджер", Admin = admin };
        var worker = new Worker { Name = "Первый", Admin = a };
        var other = new Worker { Name = "Второй", Admin = b };
        var exp = new Experience { Date = new DateTime(2026, 11, 1), Workers = new List<Worker> { worker },
            Request = new Request { Date = new DateTime(2026, 11, 1), Manager = manager,
                Client = new Client { Name = "Чат " + Guid.NewGuid().ToString("N"), CreatedDate = DateTime.UtcNow } } };
        var task = new ManagerTask { CreatorManager = manager, AssigneeManager = manager, Text = "Задание", Deadline = DateTime.Now.AddDays(1) };
        db.Experiences.Add(exp); db.Workers.Add(other); db.Admins.Add(outsider); db.ManagerTasks.Add(task);
        await db.SaveChangesAsync();
        return new(admin.AdminId, a.AdminId, b.AdminId, outsider.AdminId, exp.ExperienceId, task.ManagerTaskId);
    }

    [Fact]
    public async Task Direct_is_unique_and_private_even_from_managers()
    {
        var s = await Seed();
        await using var db = fixture.Open();
        var service = Service(db);
        var first = await service.ResolveAsync(Actor(s.Worker), ChatKinds.Direct, s.Other, default);
        var second = await service.ResolveAsync(Actor(s.Other), ChatKinds.Direct, s.Worker, default);
        Assert.True(first.Created); Assert.False(second.Created); Assert.Equal(first.Value.Id, second.Value.Id);
        var error = await Assert.ThrowsAsync<ChatException>(() => service.GetAsync(Actor(s.Manager), first.Value.Id, default));
        Assert.Equal(404, error.Status);
    }

    [Fact]
    public async Task Repeated_send_is_idempotent_and_does_not_republish()
    {
        var s = await Seed();
        await using var db = fixture.Open();
        var events = new Events(); var service = Service(db, events);
        var chat = (await service.ResolveAsync(Actor(s.Worker), ChatKinds.Direct, s.Other, default)).Value;
        var body = Text("Привет\r\nмир");
        var first = await service.SendAsync(Actor(s.Worker), chat.Id, body, default);
        var second = await service.SendAsync(Actor(s.Worker), chat.Id, body with { Text = "Привет\nмир" }, default);
        Assert.True(first.Created); Assert.False(second.Created); Assert.Equal(first.Value.Id, second.Value.Id);
        Assert.Single(events.Changes.Where(c => c.Reason == "messageCreated"));
        var conflict = await Assert.ThrowsAsync<ChatException>(() => service.SendAsync(Actor(s.Worker), chat.Id, body with { Text = "Другое" }, default));
        Assert.Equal("idempotency_conflict", conflict.Code);
        await service.DeleteAsync(Actor(s.Worker), chat.Id, first.Value.Id, default);
        var deleted = await service.SendAsync(Actor(s.Worker), chat.Id, body, default);
        Assert.Null(deleted.Value.Text); Assert.NotNull(deleted.Value.DeletedAt);
    }

    [Fact]
    public async Task Concurrent_send_of_one_key_creates_one_message()
    {
        var s = await Seed();
        Guid chatId;
        await using (var db = fixture.Open()) chatId = (await Service(db).ResolveAsync(Actor(s.Worker), ChatKinds.Direct, s.Other, default)).Value.Id;
        var body = Text("Одно сообщение");
        var results = await Task.WhenAll(Enumerable.Range(0, 6).Select(async _ => {
            await using var db = fixture.Open(); return await Service(db).SendAsync(Actor(s.Worker), chatId, body, default);
        }));
        Assert.Single(results.Where(r => r.Created));
        Assert.Single(results.Select(r => r.Value.Id).Distinct());
    }

    [Fact]
    public async Task Concurrent_distinct_sends_have_ordered_sequences_and_pages()
    {
        var s = await Seed();
        Guid chatId;
        await using (var db = fixture.Open()) chatId = (await Service(db).ResolveAsync(Actor(s.Worker), ChatKinds.Direct, s.Other, default)).Value.Id;
        await Task.WhenAll(Enumerable.Range(0, 8).Select(async n => {
            await using var db = fixture.Open(); await Service(db).SendAsync(Actor(s.Worker), chatId, Text(n.ToString()), default);
        }));
        await using var reader = fixture.Open();
        var page = await Service(reader).MessagesAsync(Actor(s.Other), chatId, null, null, 3, default);
        Assert.Equal(new[] { "6", "7", "8" }, page.Items.Select(m => m.Sequence));
        Assert.True(page.HasOlder); Assert.False(page.HasNewer);
        var older = await Service(reader).MessagesAsync(Actor(s.Other), chatId, page.OldestSequence, null, 3, default);
        Assert.Equal(new[] { "3", "4", "5" }, older.Items.Select(m => m.Sequence));
    }

    [Fact]
    public async Task Read_state_is_monotonic_counts_exclude_self_and_deleted_and_readers_are_current()
    {
        var s = await Seed(); await using var db = fixture.Open(); var service = Service(db);
        var chat = await service.CreateGroupAsync(Actor(s.Manager), new("Группа", new[] { s.Worker, s.Other }), default);
        var first = (await service.SendAsync(Actor(s.Manager), chat.Id, Text("Первое"), default)).Value;
        var last = (await service.SendAsync(Actor(s.Manager), chat.Id, Text("Второе"), default)).Value;
        Assert.Equal(2, (await service.GetAsync(Actor(s.Worker), chat.Id, default)).UnreadCount);
        Assert.Equal(0, (await service.GetAsync(Actor(s.Manager), chat.Id, default)).UnreadCount);
        await service.ReadAsync(Actor(s.Worker), chat.Id, last.Sequence, default);
        Assert.Equal(last.Sequence, (await service.ReadAsync(Actor(s.Worker), chat.Id, first.Sequence, default)).LastReadSequence);
        Assert.Contains((await service.ReadersAsync(Actor(s.Manager), chat.Id, first.Id, null, 50, default)).Items, m => m.AdminId == s.Worker);
        await service.RemoveMemberAsync(Actor(s.Manager), chat.Id, s.Worker, default);
        Assert.DoesNotContain((await service.ReadersAsync(Actor(s.Manager), chat.Id, first.Id, null, 50, default)).Items, m => m.AdminId == s.Worker);
        await service.DeleteAsync(Actor(s.Manager), chat.Id, last.Id, default);
        Assert.Equal(1, (await service.GetAsync(Actor(s.Other), chat.Id, default)).UnreadCount);
    }

    [Fact]
    public async Task Group_owner_controls_members_and_rejoining_restores_history()
    {
        var s = await Seed(); await using var db = fixture.Open(); var service = Service(db);
        var chat = await service.CreateGroupAsync(Actor(s.Manager), new("Группа", new[] { s.Worker }), default);
        var msg = (await service.SendAsync(Actor(s.Manager), chat.Id, Text("История"), default)).Value;
        Assert.Equal(403, (await Assert.ThrowsAsync<ChatException>(() => service.AddMembersAsync(Actor(s.Worker), chat.Id, new[] { s.Other }, default))).Status);
        await service.LeaveAsync(Actor(s.Worker), chat.Id, default);
        Assert.Equal(404, (await Assert.ThrowsAsync<ChatException>(() => service.MessageAsync(Actor(s.Worker), chat.Id, msg.Id, default))).Status);
        await service.AddMembersAsync(Actor(s.Manager), chat.Id, new[] { s.Worker }, default);
        Assert.Equal("История", (await service.MessageAsync(Actor(s.Worker), chat.Id, msg.Id, default)).Text);
        Assert.Equal("owner_transfer_required", (await Assert.ThrowsAsync<ChatException>(() => service.LeaveAsync(Actor(s.Manager), chat.Id, default))).Code);
        await service.TransferAsync(Actor(s.Manager), chat.Id, s.Worker, default);
        await service.LeaveAsync(Actor(s.Manager), chat.Id, default);
    }

    [Fact]
    public async Task Edits_use_versions_and_deleted_reply_has_no_old_text()
    {
        var s = await Seed(); await using var db = fixture.Open(); var service = Service(db);
        var chat = (await service.ResolveAsync(Actor(s.Worker), ChatKinds.Direct, s.Other, default)).Value;
        var msg = (await service.SendAsync(Actor(s.Worker), chat.Id, Text("Секрет"), default)).Value;
        var reply = (await service.SendAsync(Actor(s.Other), chat.Id, Text("Ответ") with { ReplyToMessageId = msg.Id }, default)).Value;
        await service.EditAsync(Actor(s.Worker), chat.Id, msg.Id, new("Исправлено", "1"), default);
        Assert.Equal("version_conflict", (await Assert.ThrowsAsync<ChatException>(() => service.EditAsync(Actor(s.Worker), chat.Id, msg.Id, new("Поздно", "1"), default))).Code);
        await service.DeleteAsync(Actor(s.Worker), chat.Id, msg.Id, default);
        var loaded = await service.MessageAsync(Actor(s.Other), chat.Id, reply.Id, default);
        Assert.True(loaded.ReplyTo!.IsDeleted); Assert.Null(loaded.ReplyTo.Preview);
    }

    [Fact]
    public async Task Empty_entity_chats_are_hidden_and_archive_allows_writing()
    {
        var s = await Seed(); await using var db = fixture.Open(); var service = Service(db);
        var chat = (await service.ResolveAsync(Actor(s.Manager), ChatKinds.ManagerTask, s.TaskId, default)).Value;
        Assert.DoesNotContain((await service.ListAsync(Actor(s.Manager), null, 100, default)).Items, c => c.Id == chat.Id);
        (await db.ManagerTasks.SingleAsync(t => t.ManagerTaskId == s.TaskId)).IsArchive = true;
        await db.SaveChangesAsync();
        await service.SendAsync(Actor(s.Manager), chat.Id, Text("После архива"), default);
        Assert.Contains((await service.ListAsync(Actor(s.Manager), null, 100, default)).Items, c => c.Id == chat.Id);
        var paged = await service.ListAsync(Actor(s.Manager), null, 1, default);
        if (paged.NextCursor != null) Assert.DoesNotContain((await service.ListAsync(Actor(s.Manager), paged.NextCursor, 1, default)).Items, c => c.Id == paged.Items[0].Id);
    }

    [Fact]
    public async Task Assignment_replacement_revokes_old_worker_and_grants_full_history()
    {
        var s = await Seed(); await using var db = fixture.Open(); var service = Service(db);
        var chat = (await service.ResolveAsync(Actor(s.Worker), ChatKinds.Experience, s.ExperienceId, default)).Value;
        var msg = (await service.SendAsync(Actor(s.Worker), chat.Id, Text("Передача"), default)).Value;
        var workerId = await db.Workers.Where(w => w.AdminId == s.Other).Select(w => w.WorkerId).SingleAsync();
        var lifecycle = new ChatLifecycle(db, new(db), new Events());
        await new UpdateExperienceCommandHandler(db, lifecycle).Handle(new() { ExperienceId = s.ExperienceId, WorkersId = new[] { workerId } }, default);
        Assert.Equal(404, (await Assert.ThrowsAsync<ChatException>(() => service.GetAsync(Actor(s.Worker), chat.Id, default))).Status);
        Assert.Equal("Передача", (await service.MessageAsync(Actor(s.Other), chat.Id, msg.Id, default)).Text);
    }

    [Fact]
    public async Task Deleting_experience_preserves_readonly_chat_and_worker_snapshot()
    {
        var s = await Seed(); await using var db = fixture.Open(); var service = Service(db);
        var chat = (await service.ResolveAsync(Actor(s.Worker), ChatKinds.Experience, s.ExperienceId, default)).Value;
        await service.SendAsync(Actor(s.Worker), chat.Id, Text("История"), default);
        await new DeleteExperienceCommandHandler(db, new(db, new(db), new Events())).Handle(new() { Id = s.ExperienceId }, default);
        Assert.Equal("contextDeleted", (await service.GetAsync(Actor(s.Worker), chat.Id, default)).ReadOnlyReason);
        Assert.Equal("chat_read_only", (await Assert.ThrowsAsync<ChatException>(() => service.SendAsync(Actor(s.Manager), chat.Id, Text("Нельзя"), default))).Code);
        Assert.False(await db.Experiences.AnyAsync(e => e.ExperienceId == s.ExperienceId));
        Assert.True(await db.Experiences.IgnoreQueryFilters().AnyAsync(e => e.ExperienceId == s.ExperienceId && e.IsArchive));
        await db.Experiences.IgnoreQueryFilters().Where(e => e.ExperienceId == s.ExperienceId).ExecuteDeleteAsync();
        Assert.Single((await service.MessagesAsync(Actor(s.Worker), chat.Id, null, null, 50, default)).Items);
    }

    [Fact]
    public async Task Owner_deactivation_selects_oldest_active_member()
    {
        var s = await Seed(); await using var db = fixture.Open(); var service = Service(db);
        var chat = await service.CreateGroupAsync(Actor(s.Manager), new("Группа", new[] { s.Worker, s.Other }), default);
        await using (var transaction = await ChatMutation.BeginAsync(db, default))
        {
            (await db.Admins.SingleAsync(a => a.AdminId == s.Manager)).IsActive = false;
            await new ChatLifecycle(db, new(db), new Events()).DisabledAsync(s.Manager, default);
            await db.SaveChangesAsync(); await transaction.CommitAsync();
        }
        Assert.Equal(Math.Min(s.Worker, s.Other), (await service.GetAsync(Actor(s.Worker), chat.Id, default)).OwnerAdminId);
        Assert.Equal(401, (await Assert.ThrowsAsync<ChatException>(() => service.GetAsync(Actor(s.Manager), chat.Id, default))).Status);
    }

    [Fact]
    public async Task Device_moves_to_new_account_and_old_account_cannot_revoke_it()
    {
        var s = await Seed(); await using var db = fixture.Open(); var service = new ChatDeviceService(db, new(db));
        var installation = Guid.NewGuid(); var token = Guid.NewGuid().ToString();
        await service.RegisterAsync(Actor(s.Worker), installation, new("android", "fcm", token), default);
        await service.RegisterAsync(Actor(s.Other), installation, new("android", "fcm", token), default);
        await service.RevokeAsync(Actor(s.Worker), installation, default);
        Assert.Equal(s.Other, (await db.NotificationDevices.SingleAsync(d => d.InstallationId == installation)).AdminId);
    }

    private sealed class Files : IChatFileStore
    {
        public Dictionary<string, byte[]> Objects { get; } = new();
        public async Task UploadAsync(string key, Stream content, string type, CancellationToken ct)
        { using var ms = new MemoryStream(); await content.CopyToAsync(ms, ct); Objects[key] = ms.ToArray(); }
        public Task<Stream> OpenReadAsync(string key, CancellationToken ct) => Task.FromResult<Stream>(new MemoryStream(Objects[key]));
        public Task DeleteAsync(string key, CancellationToken ct) { Objects.Remove(key); return Task.CompletedTask; }
    }

    [Fact]
    public async Task Attachment_binding_download_access_and_delete_cleanup_are_consistent()
    {
        var s = await Seed(); await using var db = fixture.Open(); var chats = Service(db);
        var chat = (await chats.ResolveAsync(Actor(s.Worker), ChatKinds.Direct, s.Other, default)).Value;
        var store = new Files(); var files = new ChatFileService(db, new(db), store, Options.Create(new ChatOptions()));
        var upload = await files.UploadAsync(Actor(s.Worker), chat.Id, "photo.txt", "text/plain", new MemoryStream("Файл"u8.ToArray()), default);
        var bad = await Assert.ThrowsAsync<ChatException>(() => chats.SendAsync(Actor(s.Other), chat.Id, Text("") with { AttachmentIds = new[] { upload.Id } }, default));
        Assert.Equal("attachment_unavailable", bad.Code);
        var msg = (await chats.SendAsync(Actor(s.Worker), chat.Id, Text("") with { AttachmentIds = new[] { upload.Id } }, default)).Value;
        await using (var stream = (await files.DownloadAsync(Actor(s.Other), chat.Id, upload.Id, default)).Stream) Assert.True(stream.Length > 0);
        await chats.DeleteAsync(Actor(s.Worker), chat.Id, msg.Id, default);
        Assert.Equal(404, (await Assert.ThrowsAsync<ChatException>(() => files.DownloadAsync(Actor(s.Other), chat.Id, upload.Id, default))).Status);
        await files.CleanupAsync(default);
        Assert.Empty(store.Objects);
    }

    [Theory]
    [InlineData("file.exe", "application/octet-stream", "MZ")]
    [InlineData("file.png", "image/png", "not an image")]
    [InlineData("file.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "PK")]
    public void Invalid_file_contents_are_rejected(string name, string mime, string body)
        => Assert.Equal(415, Assert.Throws<ChatException>(() => ChatFileValidation.Validate(name, mime, System.Text.Encoding.UTF8.GetBytes(body))).Status);

    [Fact]
    public async Task Failed_send_rolls_back_and_foreign_reply_or_attachment_cannot_cross_chats()
    {
        var s = await Seed(); await using var db = fixture.Open(); var events = new Events(); var service = Service(db, events);
        var first = (await service.ResolveAsync(Actor(s.Worker), "direct", s.Other, default)).Value;
        var second = (await service.ResolveAsync(Actor(s.Worker), "direct", s.Manager, default)).Value;
        var original = (await service.SendAsync(Actor(s.Worker), first.Id, Text("Первое"), default)).Value;
        var before = events.Changes.Count;
        await Assert.ThrowsAsync<ChatException>(() => service.SendAsync(Actor(s.Worker), second.Id,
            Text("Ответ") with { ReplyToMessageId = original.Id }, default));
        Assert.Equal(before, events.Changes.Count);
        Assert.False(await db.ChatMessages.AnyAsync(m => m.ChatId == second.Id));
        Assert.Equal(1, (await db.Chats.SingleAsync(c => c.Id == second.Id)).NextSequence);
        var store = new Files(); var files = new ChatFileService(db, new(db), store, Options.Create(new ChatOptions()));
        var upload = await files.UploadAsync(Actor(s.Worker), first.Id, "file.txt", "text/plain", new MemoryStream("Файл"u8.ToArray()), default);
        Assert.Equal("attachment_unavailable", (await Assert.ThrowsAsync<ChatException>(() => service.SendAsync(Actor(s.Worker), second.Id,
            Text("") with { AttachmentIds = new[] { upload.Id } }, default))).Code);
    }

    [Fact]
    public async Task Concurrent_group_additions_cannot_exceed_capacity()
    {
        var s = await Seed(); Guid chatId; int[] ids;
        await using (var db = fixture.Open())
        {
            var users = Enumerable.Range(0, 101).Select(_ => new Admin { Login = Guid.NewGuid().ToString("N") }).ToArray();
            db.Admins.AddRange(users); await db.SaveChangesAsync(); ids = users.Select(a => a.AdminId).ToArray();
            chatId = (await Service(db).CreateGroupAsync(Actor(s.Manager), new("Лимит", ids.Take(97).ToArray()), default)).Id;
        }
        var results = await Task.WhenAll(new[] { ids.Skip(97).Take(2).ToArray(), ids.Skip(99).Take(2).ToArray() }.Select(async added => {
            await using var db = fixture.Open();
            try { await Service(db).AddMembersAsync(Actor(s.Manager), chatId, added, default); return "ok"; }
            catch (ChatException e) { return e.Code; }
        }));
        Assert.Equal(1, results.Count(r => r == "ok")); Assert.Equal(1, results.Count(r => r == "group_capacity_exceeded"));
        await using var check = fixture.Open();
        Assert.Equal(100, await check.ChatMembers.CountAsync(m => m.ChatId == chatId && m.LeftAt == null));
    }

    [Fact]
    public async Task Linking_legacy_worker_account_grants_existing_history_without_member_backfill()
    {
        var s = await Seed(); await using var db = fixture.Open(); var service = Service(db);
        var chat = (await service.ResolveAsync(Actor(s.Manager), "experience", s.ExperienceId, default)).Value;
        var message = (await service.SendAsync(Actor(s.Manager), chat.Id, Text("Старая история"), default)).Value;
        var legacy = new Worker { Name = "Без аккаунта " + Guid.NewGuid() };
        (await db.Experiences.Include(e => e.Workers).SingleAsync(e => e.ExperienceId == s.ExperienceId)).Workers.Add(legacy);
        await db.SaveChangesAsync();
        legacy.Admin = new Admin { Login = Guid.NewGuid().ToString("N") }; await db.SaveChangesAsync();
        Assert.Equal("Старая история", (await service.MessageAsync(Actor(legacy.AdminId!.Value), chat.Id, message.Id, default)).Text);
        Assert.False(await db.ChatMembers.AnyAsync(m => m.ChatId == chat.Id && m.AdminId == legacy.AdminId));
    }
}
