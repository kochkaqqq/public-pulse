using Application.AiAssistant;
using Application.AiAssistant.Commands;
using Application.AiAssistant.Queries;
using Application.Chats;
using Domain.Chats;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace PulseApi.AiAssistant.Tests;

public sealed class AssistantIntegrationTests : IAsyncLifetime
{
    private readonly AssistantFixture fixture = new();
    public Task InitializeAsync() => fixture.InitializeAsync();
    public Task DisposeAsync() => fixture.DisposeAsync();
    private static SendMessageBody Text(string text, Guid? key = null) => new(key ?? Guid.NewGuid(), text, null, null);

    [Fact]
    public async Task Personal_chat_is_unique_private_text_only_and_feature_gated()
    {
        var s = await fixture.Seed(); await using var db = fixture.Open(); var chats = fixture.Chats(db);
        var chat = await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default);
        Assert.True(chat.Created); Assert.False((await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Created);
        Assert.Equal(chat.Value.Id, (await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value.Id);
        Assert.Equal(404, (await Assert.ThrowsAsync<ChatException>(() => chats.GetAsync(s.Other, chat.Value.Id, default))).Status);
        Assert.Equal(503, (await Assert.ThrowsAsync<ChatException>(() => fixture.Chats(db, false).ResolveAsync(s.Owner, ChatKinds.Assistant, null, default))).Status);
        await Assert.ThrowsAsync<ChatException>(() => chats.SendAsync(s.Owner, chat.Value.Id, new(Guid.NewGuid(), "text", null, [Guid.NewGuid()]), default));
        await Assert.ThrowsAsync<ChatException>(() => chats.AddMembersAsync(s.Owner, chat.Value.Id, [s.Other.AdminId], default));
        var ids = await new ChatAccessPolicy(db).RecipientIds(await db.Chats.SingleAsync(c => c.Id == chat.Value.Id)).ToArrayAsync();
        Assert.Equal(new[] { s.Owner.AdminId }, ids);
    }

    [Fact]
    public async Task Send_is_atomic_idempotent_busy_and_immutable()
    {
        var s = await fixture.Seed(); await using var db = fixture.Open(); var chats = fixture.Chats(db);
        var chat = (await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value;
        var body = Text("Найди выезд");
        var message = await chats.SendAsync(s.Owner, chat.Id, body, default);
        Assert.NotNull(message.Value.AssistantRunId);
        Assert.False((await chats.SendAsync(s.Owner, chat.Id, body, default)).Created);
        Assert.Equal(1, await db.AssistantRuns.CountAsync(r => r.ChatId == chat.Id));
        Assert.Equal("assistant_busy", (await Assert.ThrowsAsync<ChatException>(() => chats.SendAsync(s.Owner, chat.Id, Text("ещё"), default))).Code);
        await Assert.ThrowsAsync<ChatException>(() => chats.EditAsync(s.Owner, chat.Id, message.Value.Id, new("edit", "1"), default));
        await Assert.ThrowsAsync<ChatException>(() => chats.DeleteAsync(s.Owner, chat.Id, message.Value.Id, default));
        await using var read = fixture.Open();
        Assert.True(await read.AssistantRuns.AnyAsync(r => r.QuestionMessageId == message.Value.Id));
        Assert.True(await read.ChatMessages.AnyAsync(m => m.Id == message.Value.Id));
    }

    [Fact]
    public async Task Search_includes_archived_links_and_actual_participation_for_every_user()
    {
        var s = await fixture.Seed(true); await using var db = fixture.Open();
        fixture.Clock.Now = new(2026, 11, 2, 9, 0, 0, TimeSpan.Zero);
        var search = new AssistantSearchHandlers(db, new(db), AssistantFixture.Options(), fixture.Clock);
        foreach (var actor in new[] { s.Owner, s.Other })
        {
            var result = await search.Handle(new SearchExperiencesQuery(actor, "замена фильтров", s.ClientId,
                WorkerIds: [s.Ivanov, s.Kuznetsov], MonthsAgo: 2), default);
            var found = Assert.Single(result.Items); Assert.Equal(s.ExperienceId, found.Reference.EntityId); Assert.True(found.Reference.IsArchive);
            Assert.Contains("Назначены: Иванов", found.Reference.Evidence); Assert.Contains("Участие зарегистрировано: Кузнецов", found.Reference.Evidence);
            var requests = await search.Handle(new SearchRequestsQuery(actor, "обслуживание", s.ClientId), default);
            Assert.Equal(s.RequestId, Assert.Single(requests.Items).Reference.EntityId);
            var clients = await search.Handle(new SearchClientsQuery(actor, "Ромашка"), default);
            Assert.Contains(clients.Items, c => c.Reference.EntityId == s.ClientId && c.Reference.IsArchive);
        }
        var details = await new GetAssistantEntityHandler(db, new(db), AssistantFixture.Options())
            .Handle(new(s.Other, "experience", s.ExperienceId), default);
        Assert.Equal("Работы приняты", details.Data.GetProperty("report").GetProperty("review").GetProperty("comment").GetString());
        Assert.Single(details.Data.GetProperty("experience").GetProperty("participation").EnumerateArray());
        Assert.False(details.Data.GetRawText().Contains("password", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task Native_entity_details_require_explicit_archive_opt_in()
    {
        var s = await fixture.Seed(true); await using var db = fixture.Open();
        var clients = new Application.Objects.Queries.GetObjectDetails.GetObjectDetailsQueryHadler(db);
        var requests = new Application.Requests.Queries.GetRequestDetails.GetRequestDetailsQueryHandler(db);
        var experiences = new Application.Experiences.Queries.GetExperienceDetails.GetExperienceDetailsQueryHandler(db);
        var reports = new Application.Reports.Queries.GetReportByExperience.GetReportByExperienceQueryHandler(db);
        await Assert.ThrowsAsync<Application.Exceptions.NotFoundException>(() => clients.Handle(new() { Id = s.ClientId }, default));
        await Assert.ThrowsAsync<Application.Exceptions.NotFoundException>(() => requests.Handle(new() { RequestId = s.RequestId }, default));
        await Assert.ThrowsAsync<Application.Exceptions.NotFoundException>(() => experiences.Handle(new() { Id = s.ExperienceId }, default));
        Assert.Null(await reports.Handle(new() { ExperienceId = s.ExperienceId }, default));
        Assert.True((await clients.Handle(new() { Id = s.ClientId, IncludeArchive = true }, default)).IsArchive);
        Assert.Equal(s.ClientId, (await requests.Handle(new() { RequestId = s.RequestId, IncludeArchive = true }, default)).Client.ClientId);
        var experience = await experiences.Handle(new() { Id = s.ExperienceId, IncludeArchive = true }, default);
        Assert.Equal(s.ClientId, experience.Request.Client.ClientId); Assert.True(experience.IsArchive);
        Assert.NotNull(await reports.Handle(new() { ExperienceId = s.ExperienceId, IncludeArchive = true }, default));
    }

    [Fact]
    public async Task Search_returns_structured_report_data_and_distinguishes_missing_reports()
    {
        var s = await fixture.Seed(); await using var db = fixture.Open();
        var report = await db.Reports.SingleAsync(r => r.ExperienceId == s.ExperienceId);
        report.DoneWork = "123"; await db.SaveChangesAsync();
        var search = new AssistantSearchHandlers(db, new(db), AssistantFixture.Options(), fixture.Clock);
        var result = await search.Handle(new SearchExperiencesQuery(s.Owner, "", s.ClientId), default);
        var hit = Assert.Single(result.Items); var data = hit.Data;
        Assert.Equal(report.ReportId, data.GetProperty("report").GetProperty("reportId").GetInt32());
        Assert.Equal("123", data.GetProperty("report").GetProperty("doneWork").GetString());
        Assert.NotEqual(data.GetProperty("workPlan").GetString(), data.GetProperty("doneWork").GetString());
        Assert.Equal(s.Ivanov, Assert.Single(data.GetProperty("assignedWorkers").EnumerateArray()).GetProperty("workerId").GetInt32());
        Assert.Equal(s.Kuznetsov, Assert.Single(data.GetProperty("participation").EnumerateArray()).GetProperty("workerId").GetInt32());
        var withoutReport = new Domain.Experience { Request = await db.Requests.SingleAsync(r => r.RequestId == s.RequestId),
            Workers = [await db.Workers.SingleAsync(w => w.WorkerId == s.Ivanov)], Date = new DateTime(2026, 12, 1) };
        db.Experiences.Add(withoutReport); await db.SaveChangesAsync();
        var missing = await search.Handle(new SearchExperiencesQuery(s.Owner, "", s.ClientId), default);
        Assert.Equal(System.Text.Json.JsonValueKind.Null, missing.Items.Single(i => i.Reference.EntityId == withoutReport.ExperienceId).Data.GetProperty("report").ValueKind);
    }

    [Fact]
    public async Task Partial_search_retains_client_and_plan_does_not_become_done_work()
    {
        var s = await fixture.Seed(); await using var db = fixture.Open();
        var search = new AssistantSearchHandlers(db, new(db), AssistantFixture.Options(), fixture.Clock);
        var no = await search.Handle(new SearchExperiencesQuery(s.Owner, "несуществующая работа", s.ClientId), default); Assert.Empty(no.Items);
        var partial = await search.Handle(new SearchExperiencesQuery(s.Owner, "несуществующая работа", s.ClientId, AllowPartial: true), default);
        Assert.True(partial.Partial); Assert.Equal(s.ExperienceId, Assert.Single(partial.Items).Reference.EntityId);
        var wrong = await search.Handle(new SearchExperiencesQuery(s.Owner, "", int.MaxValue, AllowPartial: true), default); Assert.Empty(wrong.Items);
        var planned = await search.Handle(new SearchExperiencesQuery(s.Owner, "насос", s.ClientId), default);
        Assert.Contains("План: Проверить насос", Assert.Single(planned.Items).Reference.Evidence);
        var injection = await search.Handle(new SearchClientsQuery(s.Owner, "'; DROP TABLE Clients; --"), default);
        Assert.Empty(injection.Items); Assert.True(await db.Clients.AnyAsync());
    }

    [Fact]
    public async Task Lease_recovery_rejects_stale_completion_and_publishes_only_after_commit()
    {
        var s = await fixture.Seed(); await using var db = fixture.Open(); var chats = fixture.Chats(db);
        var chat = (await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value;
        var question = (await chats.SendAsync(s.Owner, chat.Id, Text("поиск"), default)).Value;
        fixture.Clock.Now = DateTimeOffset.UtcNow.AddSeconds(2);
        var runs = fixture.Runs(db); var lease = await runs.Handle(new ClaimAssistantRunCommand(), default); Assert.NotNull(lease);
        await using var secondDb = fixture.Open(); var otherWorker = fixture.Runs(secondDb);
        Assert.Null(await otherWorker.Handle(new ClaimAssistantRunCommand(), default));
        fixture.Clock.Now = fixture.Clock.Now.AddMinutes(4);
        var recovered = await otherWorker.Handle(new ClaimAssistantRunCommand(), default); Assert.NotNull(recovered);
        var answer = new AssistantAnswer("Не найдено. Уточните клиента.", [], 12, 5, 1, 1);
        Assert.False(await runs.Handle(new FinishAssistantRunCommand(lease!, answer, null), default));
        fixture.Events.OnEvent = async change => {
            if (change.ChatId == chat.Id && change.Reason == "messageCreated")
            { await using var reader = fixture.Open(); Assert.True(await reader.ChatMessages.AnyAsync(m => m.Id == change.MessageId)); }
        };
        Assert.True(await otherWorker.Handle(new FinishAssistantRunCommand(recovered!, answer, null), default));
        Assert.False(await otherWorker.Handle(new FinishAssistantRunCommand(recovered!, answer, null), default));
        fixture.Events.OnEvent = null;
        await using var read = fixture.Open(); var page = await fixture.Chats(read).MessagesAsync(s.Owner, chat.Id, null, null, 50, default);
        var reply = Assert.Single(page.Items, m => m.Author.Kind == "assistant"); Assert.Null(reply.Author.AdminId);
        Assert.Equal(question.Id, reply.ReplyTo!.Id); Assert.Equal(1, (await fixture.Chats(read).GetAsync(s.Owner, chat.Id, default)).UnreadCount);
        var run = await new GetAssistantRunHandler(read, new(read)).Handle(new(s.Owner, chat.Id, lease!.RunId), default);
        Assert.Equal("completed", run.Status); Assert.Equal(2, run.Attempts);
        await Assert.ThrowsAsync<ChatException>(() => new GetAssistantRunHandler(read, new(read)).Handle(new(s.Other, chat.Id, lease.RunId), default));
    }

    [Fact]
    public async Task Retry_after_and_account_deactivation_are_persisted()
    {
        var s = await fixture.Seed(); await using var db = fixture.Open(); var chats = fixture.Chats(db);
        var chat = (await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value;
        await chats.SendAsync(s.Owner, chat.Id, Text("вопрос"), default);
        fixture.Clock.Now = DateTimeOffset.UtcNow.AddSeconds(2); var runs = fixture.Runs(db);
        var lease = (await runs.Handle(new ClaimAssistantRunCommand(), default))!;
        await runs.Handle(new FinishAssistantRunCommand(lease, null, "openai_rate_limited", true, TimeSpan.FromMinutes(5)), default);
        Assert.Null(await runs.Handle(new ClaimAssistantRunCommand(), default));
        fixture.Clock.Now = fixture.Clock.Now.AddMinutes(6);
        lease = (await runs.Handle(new ClaimAssistantRunCommand(), default))!;
        await runs.Handle(new FinishAssistantRunCommand(lease, null, "invalid_answer"), default);
        await runs.Handle(new RetryAssistantRunCommand(s.Owner, chat.Id, lease.RunId), default);
        lease = (await runs.Handle(new ClaimAssistantRunCommand(), default))!;
        var owner = await db.Admins.SingleAsync(a => a.AdminId == s.Owner.AdminId); owner.IsActive = false; await db.SaveChangesAsync();
        await runs.Handle(new FinishAssistantRunCommand(lease, new("ответ", [], 0, 0, 1, 1), null), default);
        Assert.Equal("cancelled", (await db.AssistantRuns.SingleAsync(r => r.Id == lease.RunId)).Status);
        Assert.False(await db.ChatMessages.AnyAsync(m => m.ChatId == chat.Id && m.AuthorKind == "assistant"));
    }

    [Fact]
    public async Task Migration_upgrades_existing_chat_messages_without_changing_them()
    {
        await using var db = fixture.Open();
        var account = new Domain.Admin { Login = Guid.NewGuid().ToString("N") }; db.Admins.Add(account); await db.SaveChangesAsync();
        var chat = new Chat { Kind = ChatKinds.Group, OwnerAdminId = account.AdminId }; db.Chats.Add(chat);
        var message = new ChatMessage { ChatId = chat.Id, AuthorAdminId = account.AdminId, ClientMessageId = Guid.NewGuid(), Sequence = 1, Text = "старое сообщение" };
        db.ChatMessages.Add(message); await db.SaveChangesAsync();
        var migration = new Pulse.DataBase.Migrations.AddAiAssistant(); var sql = db.GetService<IMigrationsSqlGenerator>();
        await using var tx = await db.Database.BeginTransactionAsync();
        foreach (var command in sql.Generate(migration.DownOperations, db.Model)) await db.Database.ExecuteSqlRawAsync(command.CommandText);
        foreach (var command in sql.Generate(migration.UpOperations, db.Model)) await db.Database.ExecuteSqlRawAsync(command.CommandText);
        await tx.CommitAsync();
        Assert.Equal("старое сообщение", (await db.ChatMessages.AsNoTracking().SingleAsync(m => m.Id == message.Id)).Text);
    }

    [Fact]
    public async Task Concurrent_sends_and_claims_create_one_question_one_run_and_one_lease()
    {
        var s = await fixture.Seed(); Guid chatId;
        await using (var db = fixture.Open()) chatId = (await fixture.Chats(db).ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value.Id;
        var body = Text("Один запрос");
        async Task<ResourceResult<MessageDto>> Send()
        { await using var db = fixture.Open(); return await fixture.Chats(db).SendAsync(s.Owner, chatId, body, default); }
        var sent = await Task.WhenAll(Send(), Send());
        Assert.Single(sent, x => x.Created); Assert.Equal(sent[0].Value.Id, sent[1].Value.Id);
        fixture.Clock.Now = DateTimeOffset.UtcNow.AddSeconds(2);
        async Task<AssistantLease?> Claim()
        { await using var db = fixture.Open(); return await fixture.Runs(db).Handle(new ClaimAssistantRunCommand(), default); }
        var leases = await Task.WhenAll(Claim(), Claim()); Assert.Single(leases, x => x != null);
    }

    [Theory]
    [InlineData("search")]
    [InlineData("details")]
    public async Task Revoked_sessions_cannot_use_assistant_data_queries(string operation)
    {
        var s = await fixture.Seed(); await using var db = fixture.Open();
        var owner = await db.Admins.SingleAsync(a => a.AdminId == s.Owner.AdminId); owner.SessionVersion++; await db.SaveChangesAsync();
        var error = operation == "search"
            ? await Assert.ThrowsAsync<ChatException>(() => new AssistantSearchHandlers(db, new(db), AssistantFixture.Options(), fixture.Clock).Handle(new SearchClientsQuery(s.Owner, "Ромашка"), default))
            : await Assert.ThrowsAsync<ChatException>(() => new GetAssistantEntityHandler(db, new(db), AssistantFixture.Options()).Handle(new(s.Owner, "client", s.ClientId), default));
        Assert.Equal(401, error.Status);
    }

    [Fact]
    public async Task Crashed_final_attempt_becomes_failed_instead_of_staying_busy_forever()
    {
        var s = await fixture.Seed(); await using var db = fixture.Open(); var chats = fixture.Chats(db);
        var chat = (await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value;
        await chats.SendAsync(s.Owner, chat.Id, Text("вопрос"), default);
        fixture.Clock.Now = DateTimeOffset.UtcNow.AddSeconds(2); var runs = fixture.Runs(db);
        for (var i = 0; i < 3; i++)
        { Assert.NotNull(await runs.Handle(new ClaimAssistantRunCommand(), default)); fixture.Clock.Now = fixture.Clock.Now.AddMinutes(4); }
        Assert.Null(await runs.Handle(new ClaimAssistantRunCommand(), default));
        Assert.Equal("failed", (await db.AssistantRuns.SingleAsync(r => r.ChatId == chat.Id)).Status);
        Assert.True((await chats.SendAsync(s.Owner, chat.Id, Text("новый вопрос"), default)).Created);
    }

    [Theory]
    [InlineData("замена фильтров")]
    [InlineData("меняли фильтры")]
    [InlineData("ЗАМЕНА ФИЛЬТРОВ")]
    [InlineData("заменены фильтры")]
    public async Task Russian_case_and_synonyms_work_without_a_report(string text)
    {
        var s = await fixture.Seed(); await using var db = fixture.Open();
        var report = await db.Reports.SingleAsync(q => q.ExperienceId == s.ExperienceId);
        report.DoneWork = "Другая работа"; await db.SaveChangesAsync();
        var result = await new AssistantSearchHandlers(db, new(db), AssistantFixture.Options(), fixture.Clock)
            .Handle(new SearchExperiencesQuery(s.Owner, text, s.ClientId), default);
        Assert.Equal(s.ExperienceId, Assert.Single(result.Items).Reference.EntityId);
    }

    [Fact]
    public async Task Approximate_dates_use_configured_local_day_and_explicit_widening()
    {
        var s = await fixture.Seed(); await using var db = fixture.Open();
        fixture.Clock.Now = new(2026, 11, 1, 20, 30, 0, TimeSpan.Zero); // November 2 in Yekaterinburg.
        var experience = await db.Experiences.SingleAsync(e => e.ExperienceId == s.ExperienceId);
        experience.Date = new(2026, 10, 2); await db.SaveChangesAsync();
        var search = new AssistantSearchHandlers(db, new(db), AssistantFixture.Options(), fixture.Clock);
        Assert.Single((await search.Handle(new SearchExperiencesQuery(s.Owner, "", s.ClientId, MonthsAgo: 2), default)).Items);
        experience.Date = new(2026, 10, 25); await db.SaveChangesAsync();
        Assert.Empty((await search.Handle(new SearchExperiencesQuery(s.Owner, "", s.ClientId, MonthsAgo: 2), default)).Items);
        var widened = await search.Handle(new SearchExperiencesQuery(s.Owner, "", s.ClientId, MonthsAgo: 2, WidenDate: true), default);
        Assert.Single(widened.Items); Assert.Contains("60", widened.Explanation);
    }

    [Fact]
    public async Task Exact_day_search_accepts_the_reported_question_tool_arguments()
    {
        var s = await fixture.Seed(); await using var db = fixture.Open();
        var experience = await db.Experiences.SingleAsync(e => e.ExperienceId == s.ExperienceId);
        experience.Date = new(2025, 11, 2); await db.SaveChangesAsync();
        var search = new AssistantSearchHandlers(db, new(db), AssistantFixture.Options(), fixture.Clock);
        var result = await search.Handle(new SearchExperiencesQuery(s.Owner, "", WorkerIds: [], From: new(2025, 11, 2), To: new(2025, 11, 2)), default);
        Assert.Equal(s.ExperienceId, Assert.Single(result.Items).Reference.EntityId);
        Assert.Empty((await search.Handle(new SearchExperiencesQuery(s.Owner, "", From: new(2025, 11, 3), To: new(2025, 11, 3)), default)).Items);
    }
}
