using System.Text.Json;
using Application.AiAssistant;
using Application.AiAssistant.Commands;
using Application.Chats;
using Application.Interfaces;
using Domain.Chats;
using MediatR;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Logging;
using Microsoft.EntityFrameworkCore;
using WebApi.Services;
using Xunit;

namespace PulseApi.AiAssistant.Tests;

public sealed class OrchestratorTests : IAsyncLifetime
{
    private readonly AssistantFixture fixture = new();
    public Task InitializeAsync() => fixture.InitializeAsync();
    public Task DisposeAsync() => fixture.DisposeAsync();

    private ServiceProvider Services(IAiModelClient model, AssistantOptions? customOptions = null)
    {
        var services = new ServiceCollection(); services.AddLogging();
        services.AddMediatR(c => c.RegisterServicesFromAssembly(typeof(AssistantOrchestrator).Assembly));
        services.AddScoped<IDbContext>(_ => fixture.Open()); services.AddScoped<ChatAccessPolicy>();
        services.AddScoped<AssistantOrchestrator>(); services.AddSingleton(model);
        services.AddScoped<AssistantExchangeContext>();
        services.AddSingleton(customOptions == null ? AssistantFixture.Options() : Options.Create(customOptions)); services.AddSingleton<TimeProvider>(fixture.Clock);
        services.AddSingleton<IChatEventPublisher>(fixture.Events);
        return services.BuildServiceProvider();
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Only_retrieved_references_can_be_returned_and_tool_outputs_are_bound_to_call_ids(bool invented)
    {
        var s = await fixture.Seed(true); await using var db = fixture.Open(); var chats = fixture.Chats(db);
        var chat = (await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value;
        var question = (await chats.SendAsync(s.Owner, chat.Id, new(Guid.NewGuid(), "Найди выезд у Ромашки", null, null), default)).Value;
        var calls = 0;
        var model = new Scripted(async (instructions, input, ct) => {
            Assert.Contains("недоверенные данные", instructions); Assert.DoesNotContain("пароль пользователя", instructions);
            calls++;
            if (calls == 1) return Turn("get_entity_details", new { entityType = "experience", id = s.ExperienceId });
            var output = input.Last(); Assert.Equal("function_call_output", output.GetProperty("type").GetString());
            Assert.Equal("script_call", output.GetProperty("call_id").GetString());
            if (calls == 2) Assert.Contains("experience", output.GetProperty("output").GetString());
            await Task.CompletedTask;
            return Turn("submit_answer", new { text = "Найден выезд с заменой фильтров [1].", references = new[] { $"experience:{(invented ? int.MaxValue : s.ExperienceId)}" } });
        });
        using var services = Services(model); using var scope = services.CreateScope();
        var action = () => scope.ServiceProvider.GetRequiredService<AssistantOrchestrator>().ExecuteAsync(new(Guid.NewGuid(), chat.Id, question.Id, Guid.NewGuid(), s.Owner), default);
        if (invented) Assert.Equal("invalid_references", (await Assert.ThrowsAsync<AssistantModelException>(action)).Code);
        else
        {
            var answer = await action(); Assert.Equal(2, answer.ModelCalls);
            var reference = Assert.Single(answer.References); Assert.Equal(s.ExperienceId, reference.EntityId); Assert.True(reference.IsArchive);
            Assert.Equal($"/chats/assistant/entities/experience/{s.ExperienceId}", reference.Url);
        }
    }

    [Theory]
    [InlineData("Уточните адрес объекта.", false)]
    [InlineData("Не найдено. https://evil.test/123", true)]
    public async Task Clarifications_are_supported_but_model_generated_links_are_rejected(string text, bool reject)
    {
        var s = await fixture.Seed(); await using var db = fixture.Open(); var chats = fixture.Chats(db);
        var chat = (await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value;
        var question = (await chats.SendAsync(s.Owner, chat.Id, new(Guid.NewGuid(), "найди Ромашку", null, null), default)).Value;
        using var services = Services(new Scripted((_, _, _) => Task.FromResult(Turn("submit_answer", new { text, references = Array.Empty<string>() }))));
        using var scope = services.CreateScope();
        var action = () => scope.ServiceProvider.GetRequiredService<AssistantOrchestrator>().ExecuteAsync(new(Guid.NewGuid(), chat.Id, question.Id, Guid.NewGuid(), s.Owner), default);
        if (reject) await Assert.ThrowsAsync<AssistantModelException>(action);
        else Assert.Equal(text, (await action()).Text);
    }

    private static ModelTurn Turn(string name, object args)
    {
        var call = new ModelCall("script_call", name, AssistantJson.Serialize(args));
        return new([AssistantJson.Element(new { type = "function_call", call_id = call.CallId, name, arguments = call.Arguments })], [call], null, 10, 5);
    }

    [Fact]
    public async Task Hosted_worker_processes_a_persisted_question_and_delivers_one_answer()
    {
        var s = await fixture.Seed(); Guid chatId;
        await using (var db = fixture.Open())
        {
            var chats = fixture.Chats(db); chatId = (await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value.Id;
            await chats.SendAsync(s.Owner, chatId, new(Guid.NewGuid(), "Уточни, какой объект нужен", null, null), default);
        }
        fixture.Clock.Now = DateTimeOffset.UtcNow.AddSeconds(2);
        var calls = 0;
        using var services = Services(new Inspecting((_, input, tools) => {
            if (++calls == 1) return Turn("get_entity_details", new { entityType = "experience", id = s.ExperienceId });
            if (calls == 2) return Plain("Найден выезд [1].");
            Assert.Equal("submit_answer", Assert.Single(tools).Name);
            Assert.Contains(input, x => x.TryGetProperty("type", out var type) && type.GetString() == "message");
            return Turn("submit_answer", new { text = "Найден выезд [1].", references = new[] { $"experience:{s.ExperienceId}" } });
        }));
        using var worker = new AssistantWorker(services.GetRequiredService<IServiceScopeFactory>(), AssistantFixture.Options(), NullLogger<AssistantWorker>.Instance);
        await worker.StartAsync(default);
        try
        {
            using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(15));
            while (true)
            {
                await using var db = fixture.Open();
                if (await db.AssistantRuns.AnyAsync(r => r.ChatId == chatId && r.Status == "completed", deadline.Token)) break;
                await Task.Delay(100, deadline.Token);
            }
        }
        finally { await worker.StopAsync(default); }
        await using var read = fixture.Open();
        Assert.Equal(1, await read.ChatMessages.CountAsync(m => m.ChatId == chatId && m.AuthorKind == "assistant"));
        var run = await read.AssistantRuns.SingleAsync(r => r.ChatId == chatId);
        Assert.Equal(3, run.ModelCalls); Assert.Equal(30, run.InputTokens);
        Assert.Contains(fixture.Events.Changes, e => e.ChatId == chatId && e.Reason == "messageCreated" && e.MessageId == run.AnswerMessageId);
    }
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Followup_history_contains_prior_reference_ids_but_they_need_fresh_retrieval(bool retrieve)
    {
        var s = await fixture.Seed(); Guid chatId; Guid questionId;
        await using (var db = fixture.Open())
        {
            var chats = fixture.Chats(db); chatId = (await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value.Id;
            await chats.SendAsync(s.Owner, chatId, new(Guid.NewGuid(), "Найди выезд", null, null), default);
            fixture.Clock.Now = DateTimeOffset.UtcNow.AddSeconds(2);
            var runs = fixture.Runs(db); var lease = (await runs.Handle(new ClaimAssistantRunCommand(), default))!;
            var reference = Application.AiAssistant.Queries.AssistantText.Reference("experience", s.ExperienceId, "Найденный выезд", false, "Фильтры");
            await runs.Handle(new FinishAssistantRunCommand(lease, new("Выезд [1]\nИсторические ссылки (для уточнений, перепроверь через инструменты): []", [reference], 0, 0, 1, 1), null), default);
            questionId = (await chats.SendAsync(s.Owner, chatId, new(Guid.NewGuid(), "Покажи первый подробнее", null, null), default)).Value.Id;
        }
        var calls = 0;
        var model = new Scripted((instructions, input, _) => {
            var prior = input.Single(x => x.TryGetProperty("role", out var role) && role.GetString() == "assistant").GetProperty("content").GetString()!;
            Assert.DoesNotContain("entityId", prior);
            Assert.DoesNotContain("Исторические ссылки", prior);
            Assert.Contains($"\"entityId\":{s.ExperienceId}", instructions); Assert.Contains("\"number\":1", instructions);
            if (++calls == 1 && retrieve) return Task.FromResult(Turn("get_entity_details", new { entityType = "experience", id = s.ExperienceId }));
            return Task.FromResult(Turn("submit_answer", new { text = "Первый выезд [1]", references = new[] { $"experience:{s.ExperienceId}" } }));
        });
        using var services = Services(model); using var scope = services.CreateScope();
        var execute = () => scope.ServiceProvider.GetRequiredService<AssistantOrchestrator>()
            .ExecuteAsync(new(Guid.NewGuid(), chatId, questionId, Guid.NewGuid(), s.Owner), default);
        if (retrieve) Assert.Equal(s.ExperienceId, Assert.Single((await execute()).References).EntityId);
        else Assert.Equal("invalid_references", (await Assert.ThrowsAsync<AssistantModelException>(execute)).Code);
        await using var stored = fixture.Open();
        Assert.Contains("Исторические ссылки", (await stored.ChatMessages.SingleAsync(m => m.ChatId == chatId && m.AuthorKind == "assistant")).Text);
    }

    [Fact]
    public async Task Invalid_zero_filters_and_stale_date_are_corrected_before_searching_the_latest_day()
    {
        var s = await fixture.Seed(); await using var db = fixture.Open(); var chats = fixture.Chats(db);
        var experience = await db.Experiences.SingleAsync(e => e.ExperienceId == s.ExperienceId);
        experience.Date = new DateTime(2025, 11, 12); await db.SaveChangesAsync();
        var chat = (await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value;
        await chats.SendAsync(s.Owner, chat.Id, new(Guid.NewGuid(), "Выезды 2 ноября 2025 года по Стерну", null, null), default);
        var previous = await db.AssistantRuns.SingleAsync(r => r.ChatId == chat.Id); previous.Status = "failed"; await db.SaveChangesAsync();
        var question = (await chats.SendAsync(s.Owner, chat.Id, new(Guid.NewGuid(), "напиши какие были выезды 12 ноября 2025 года", null, null), default)).Value;
        var count = 0;
        var model = new Scripted((_, input, _) => {
            count++;
            if (count == 1) return Task.FromResult(Turn("search_experiences", SearchContractTests.Search(clientId: 0, requestId: 0, monthsAgo: 0, from: "2025-11-02", to: "2025-11-02")));
            var output = input.Last().GetProperty("output").GetString()!;
            if (count == 2)
            {
                Assert.Contains("clientId", output); Assert.Contains("requestId", output);
                return Task.FromResult(Turn("search_experiences", SearchContractTests.Search(from: "2025-11-02", to: "2025-11-02")));
            }
            if (count == 3)
            {
                Assert.Contains("2025-11-12", output);
                return Task.FromResult(Turn("search_experiences", SearchContractTests.Search()));
            }
            Assert.Contains($"\"entityId\":{s.ExperienceId}", output);
            return Task.FromResult(Turn("submit_answer", new { text = "Найден выезд 12 ноября [1].", references = new[] { $"experience:{s.ExperienceId}" } }));
        });
        using var services = Services(model); using var scope = services.CreateScope();
        var answer = await scope.ServiceProvider.GetRequiredService<AssistantOrchestrator>().ExecuteAsync(new(Guid.NewGuid(), chat.Id, question.Id, Guid.NewGuid(), s.Owner), default);
        Assert.Equal(4, answer.ModelCalls); Assert.Equal(s.ExperienceId, Assert.Single(answer.References).EntityId);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Repeated_invalid_arguments_force_a_final_answer_and_noncompliant_models_stop_safely(bool complies)
    {
        var s = await fixture.Seed(); await using var db = fixture.Open(); var chats = fixture.Chats(db);
        var chat = (await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value;
        var question = (await chats.SendAsync(s.Owner, chat.Id, new(Guid.NewGuid(), "Найди выезды", null, null), default)).Value;
        var count = 0;
        var model = new WithTools((tools) => {
            count++;
            if (count >= 3)
            {
                Assert.Equal("submit_answer", Assert.Single(tools).Name);
                if (complies) return Turn("submit_answer", new { text = "Не удалось выполнить поиск. Уточните клиента или сотрудника.", references = Array.Empty<string>() });
            }
            return Turn("search_experiences", SearchContractTests.Search(clientId: 0));
        });
        var options = new AssistantOptions { Enabled = true, Model = "test", ApiKey = "test", MaxModelCalls = 4 };
        using var services = Services(model, options); using var scope = services.CreateScope();
        var answer = await scope.ServiceProvider.GetRequiredService<AssistantOrchestrator>().ExecuteAsync(new(Guid.NewGuid(), chat.Id, question.Id, Guid.NewGuid(), s.Owner), default);
        Assert.Equal(3, answer.ModelCalls); Assert.Empty(answer.References);
        Assert.Contains(complies ? "Не удалось выполнить поиск" : "Не удалось завершить поиск", answer.Text);
    }

    [Fact]
    public async Task Last_model_call_is_reserved_for_finishing_with_verified_results()
    {
        var s = await fixture.Seed(); await using var db = fixture.Open(); var chats = fixture.Chats(db);
        var chat = (await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value;
        var question = (await chats.SendAsync(s.Owner, chat.Id, new(Guid.NewGuid(), "Найди Ромашку", null, null), default)).Value;
        var count = 0;
        var model = new WithTools(tools => {
            if (++count == 1) return Turn("get_entity_details", new { entityType = "client", id = s.ClientId });
            Assert.Equal("submit_answer", Assert.Single(tools).Name);
            return Turn("submit_answer", new { text = "Клиент найден [1].", references = new[] { $"client:{s.ClientId}" } });
        });
        using var services = Services(model, new() { Enabled = true, Model = "test", ApiKey = "test", MaxModelCalls = 2 });
        using var scope = services.CreateScope();
        var answer = await scope.ServiceProvider.GetRequiredService<AssistantOrchestrator>().ExecuteAsync(new(Guid.NewGuid(), chat.Id, question.Id, Guid.NewGuid(), s.Owner), default);
        Assert.Equal(2, answer.ModelCalls); Assert.Equal(s.ClientId, Assert.Single(answer.References).EntityId);
    }

    private sealed class WithTools(Func<IReadOnlyList<ModelTool>, ModelTurn> respond) : IAiModelClient
    {
        public Task<ModelTurn> RespondAsync(string instructions, IReadOnlyList<JsonElement> input, IReadOnlyList<ModelTool> tools, CancellationToken ct)
            => Task.FromResult(respond(tools));
    }

    private sealed class Inspecting(Func<string, IReadOnlyList<JsonElement>, IReadOnlyList<ModelTool>, ModelTurn> respond) : IAiModelClient
    {
        public Task<ModelTurn> RespondAsync(string instructions, IReadOnlyList<JsonElement> input, IReadOnlyList<ModelTool> tools, CancellationToken ct)
            => Task.FromResult(respond(instructions, input, tools));
    }

    private static ModelTurn Plain(string text) => new([
        AssistantJson.Element(new { type = "message", role = "assistant", content = new[] { new { type = "output_text", text } } })
    ], [], null, 10, 5, "plain-request-id");

    [LiveAiFact]
    public async Task Synthetic_scheduled_experience_smoke_uses_the_configured_gateway()
    {
        var s = await fixture.Seed(); await using var db = fixture.Open(); var chats = fixture.Chats(db);
        var experience = await db.Experiences.SingleAsync(e => e.ExperienceId == s.ExperienceId);
        experience.Date = new DateTime(2026, 12, 1); experience.WorkPlan = "Тестовая проверка вентиляции";
        var report = await db.Reports.SingleAsync(r => r.ExperienceId == s.ExperienceId); report.DoneWork = "123";
        await db.SaveChangesAsync();
        var chat = (await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value;
        var question = (await chats.SendAsync(s.Owner, chat.Id, new(Guid.NewGuid(), "Какие выезды запланированы на 1 декабря 2026 года?", null, null), default)).Value;
        var options = new AssistantOptions {
            Enabled = true, Model = Environment.GetEnvironmentVariable("PULSE_AI_LIVE_MODEL")!, ApiKey = Environment.GetEnvironmentVariable("OPENAI_API_KEY")!,
            BaseUrl = Environment.GetEnvironmentVariable("PULSE_AI_LIVE_BASE_URL") ?? "https://api.openai.com/v1/",
            ResponsesPath = Environment.GetEnvironmentVariable("PULSE_AI_LIVE_RESPONSES_PATH") ?? "responses",
            IncludeEncryptedReasoning = Environment.GetEnvironmentVariable("PULSE_AI_LIVE_INCLUDE_ENCRYPTED_REASONING") != "false"
        };
        using var http = new HttpClient { Timeout = Timeout.InfiniteTimeSpan };
        using var services = Services(new OpenAiModelClient(http, Options.Create(options)), options); using var scope = services.CreateScope();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(120));
        var answer = await scope.ServiceProvider.GetRequiredService<AssistantOrchestrator>().ExecuteAsync(new(Guid.NewGuid(), chat.Id, question.Id, Guid.NewGuid(), s.Owner), timeout.Token);
        Assert.Equal(s.ExperienceId, Assert.Single(answer.References).EntityId);
        Assert.Null(AssistantAnswerPolicy.Rejection(answer.Text)); Assert.DoesNotContain("#123", answer.Text);
        Assert.InRange(answer.ModelCalls, 1, options.MaxModelCalls);
    }

    [Theory]
    [InlineData("plain", true)]
    [InlineData("plain", false)]
    [InlineData("references", true)]
    [InlineData("references", false)]
    [InlineData("service", true)]
    [InlineData("service", false)]
    [InlineData("url", true)]
    [InlineData("url", false)]
    [InlineData("schema", true)]
    [InlineData("schema", false)]
    [InlineData("forbidden_tool", false)]
    public async Task Final_answer_has_one_shared_recovery_attempt(string failure, bool fixes)
    {
        var s = await fixture.Seed(); await using var db = fixture.Open(); var chats = fixture.Chats(db);
        var chat = (await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value;
        var question = (await chats.SendAsync(s.Owner, chat.Id, new(Guid.NewGuid(), "Найди выезд", null, null), default)).Value;
        var calls = 0;
        ModelTurn Invalid() => failure switch {
            "plain" or "forbidden_tool" => Plain("Ответ ещё не прошёл проверку"),
            "references" => Turn("submit_answer", new { text = "Выезд [1]", references = new[] { "experience:2147483647" } }),
            "service" => Turn("submit_answer", new { text = "Ответ historical_references: []", references = Array.Empty<string>() }),
            "url" => Turn("submit_answer", new { text = "https://private.test", references = Array.Empty<string>() }),
            _ => Turn("submit_answer", new { text = "Нет обязательного references" })
        };
        var model = new Inspecting((instructions, _, tools) => {
            if (++calls == 1) return Turn("get_entity_details", new { entityType = "experience", id = s.ExperienceId });
            if (calls == 2) return Invalid();
            Assert.Equal(3, calls); Assert.Equal("submit_answer", Assert.Single(tools).Name);
            Assert.Contains($"experience:{s.ExperienceId}", instructions);
            if (failure == "forbidden_tool") return Turn("search_clients", new { text = "не выполнять" });
            return fixes ? Turn("submit_answer", new { text = "Найден выезд [1].", references = new[] { $"experience:{s.ExperienceId}" } }) : Invalid();
        });
        using var services = Services(model); using var scope = services.CreateScope();
        var execute = () => scope.ServiceProvider.GetRequiredService<AssistantOrchestrator>().ExecuteAsync(new(Guid.NewGuid(), chat.Id, question.Id, Guid.NewGuid(), s.Owner), default);
        if (fixes)
        {
            var answer = await execute(); Assert.Equal(3, answer.ModelCalls); Assert.Equal(30, answer.InputTokens);
            Assert.Equal(s.ExperienceId, Assert.Single(answer.References).EntityId);
        }
        else
        {
            var error = await Assert.ThrowsAsync<AssistantModelException>(execute);
            Assert.Equal(failure == "plain" ? "answer_tool_required" : failure == "references" ? "invalid_references" : "invalid_answer", error.Code);
        }
        Assert.Equal(3, calls);
        Assert.False(await db.ChatMessages.AnyAsync(m => m.ChatId == chat.Id && m.AuthorKind == "assistant"));
    }

    [Fact]
    public async Task No_extra_model_call_is_made_when_recovery_budget_is_exhausted()
    {
        var s = await fixture.Seed(); await using var db = fixture.Open(); var chats = fixture.Chats(db);
        var chat = (await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value;
        var question = (await chats.SendAsync(s.Owner, chat.Id, new(Guid.NewGuid(), "вопрос", null, null), default)).Value;
        var calls = 0;
        using var services = Services(new Inspecting((_, _, _) => { calls++; return Plain("Не публиковать"); }),
            new() { Enabled = true, Model = "test", ApiKey = "test", MaxModelCalls = 1 });
        using var scope = services.CreateScope();
        Assert.Equal("answer_tool_required", (await Assert.ThrowsAsync<AssistantModelException>(() => scope.ServiceProvider.GetRequiredService<AssistantOrchestrator>()
            .ExecuteAsync(new(Guid.NewGuid(), chat.Id, question.Id, Guid.NewGuid(), s.Owner), default))).Code);
        Assert.Equal(1, calls);
    }

    [Fact]
    public async Task Exhausted_tool_budget_cannot_be_extended_to_repair_a_final_answer()
    {
        var s = await fixture.Seed(); await using var db = fixture.Open(); var chats = fixture.Chats(db);
        var chat = (await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value;
        var question = (await chats.SendAsync(s.Owner, chat.Id, new(Guid.NewGuid(), "вопрос", null, null), default)).Value;
        var calls = 0;
        using var services = Services(new Inspecting((_, _, _) => { calls++; return Turn("submit_answer", new { text = "historical_references: []", references = Array.Empty<string>() }); }),
            new() { Enabled = true, Model = "test", ApiKey = "test", MaxToolCalls = 1 });
        using var scope = services.CreateScope();
        Assert.Equal("invalid_answer", (await Assert.ThrowsAsync<AssistantModelException>(() => scope.ServiceProvider.GetRequiredService<AssistantOrchestrator>()
            .ExecuteAsync(new(Guid.NewGuid(), chat.Id, question.Id, Guid.NewGuid(), s.Owner), default))).Code);
        Assert.Equal(1, calls);
    }

    [Fact]
    public async Task Mixed_final_and_search_batch_is_not_executed_and_has_protocol_outputs_for_recovery()
    {
        var s = await fixture.Seed(); await using var db = fixture.Open(); var chats = fixture.Chats(db);
        var chat = (await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value;
        var question = (await chats.SendAsync(s.Owner, chat.Id, new(Guid.NewGuid(), "Найди объект", null, null), default)).Value;
        var count = 0;
        using var services = Services(new Inspecting((_, input, tools) => {
            if (++count == 1)
            {
                var search = Turn("search_clients", new { text = "Ромашка" });
                var finish = Turn("submit_answer", new { text = "Черновик", references = Array.Empty<string>() });
                var secondCall = finish.Calls[0] with { CallId = "second_call" };
                return new ModelTurn([search.Output[0], AssistantJson.Element(new { type = "function_call", call_id = secondCall.CallId, name = secondCall.Name, arguments = secondCall.Arguments })],
                    [search.Calls[0], secondCall], null, 10, 5);
            }
            Assert.Equal("submit_answer", Assert.Single(tools).Name);
            Assert.Equal(2, input.Count(x => x.TryGetProperty("type", out var type) && type.GetString() == "function_call_output"));
            // The rejected search was not executed and cannot authorize a reference.
            return Turn("submit_answer", new { text = "Клиент найден [1]", references = new[] { $"client:{s.ClientId}" } });
        }));
        using var scope = services.CreateScope();
        Assert.Equal("invalid_references", (await Assert.ThrowsAsync<AssistantModelException>(() => scope.ServiceProvider.GetRequiredService<AssistantOrchestrator>()
            .ExecuteAsync(new(Guid.NewGuid(), chat.Id, question.Id, Guid.NewGuid(), s.Owner), default))).Code);
        Assert.Equal(2, count);
    }

    private sealed class Scripted(Func<string, IReadOnlyList<JsonElement>, CancellationToken, Task<ModelTurn>> respond) : IAiModelClient
    {
        public Task<ModelTurn> RespondAsync(string instructions, IReadOnlyList<JsonElement> input, IReadOnlyList<ModelTool> tools, CancellationToken ct) => respond(instructions, input, ct);
    }

    [Fact]
    public async Task Scoped_exchange_context_identifies_the_run_attempt_and_model_call()
    {
        var s = await fixture.Seed(); await using var db = fixture.Open(); var chats = fixture.Chats(db);
        var chat = (await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value;
        var question = (await chats.SendAsync(s.Owner, chat.Id, new(Guid.NewGuid(), "вопрос", null, null), default)).Value;
        var runId = Guid.NewGuid(); AssistantExchangeContext? context = null;
        var model = new Scripted((_, _, _) => {
            Assert.NotNull(context); Assert.Equal(runId, context.RunId); Assert.Equal(chat.Id, context.ChatId);
            Assert.Equal(question.Id, context.QuestionMessageId); Assert.Equal(3, context.Attempt); Assert.Equal(1, context.ModelCall);
            return Task.FromResult(Turn("submit_answer", new { text = "Уточните объект.", references = Array.Empty<string>() }));
        });
        using var services = Services(model); using var scope = services.CreateScope();
        context = scope.ServiceProvider.GetRequiredService<AssistantExchangeContext>();
        await scope.ServiceProvider.GetRequiredService<AssistantOrchestrator>().ExecuteAsync(new(runId, chat.Id, question.Id, Guid.NewGuid(), s.Owner, 3), default);
    }

    [Fact]
    public async Task Missing_tool_call_has_correlated_diagnostics_without_logging_private_text()
    {
        var s = await fixture.Seed(); await using var db = fixture.Open(); var chats = fixture.Chats(db);
        var chat = (await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value;
        var question = (await chats.SendAsync(s.Owner, chat.Id, new(Guid.NewGuid(), "private-question-sentinel", null, null), default)).Value;
        var logger = new RecordedLogger<AssistantOrchestrator>();
        var model = new Scripted((_, _, _) => Task.FromResult(new ModelTurn(
            [AssistantJson.Element(new { type = "message", content = "private-answer-sentinel" })], [], null, 7, 3, "gateway-request-123")));
        using var services = Services(model); using var scope = services.CreateScope();
        var orchestrator = new AssistantOrchestrator(db, scope.ServiceProvider.GetRequiredService<MediatR.ISender>(), model,
            AssistantFixture.Options(), fixture.Clock, logger);
        var runId = Guid.NewGuid();
        var error = await Assert.ThrowsAsync<AssistantModelException>(() => orchestrator.ExecuteAsync(new(runId, chat.Id, question.Id, Guid.NewGuid(), s.Owner), default));
        Assert.Equal("answer_tool_required", error.Code); Assert.Equal("gateway-request-123", error.Details!.RequestId);
        Assert.Equal("validating_model_response", orchestrator.Stage);
        var log = string.Join("\n", logger.Messages);
        Assert.Contains(runId.ToString(), log); Assert.Contains("gateway-request-123", log); Assert.Contains("message", log);
        Assert.DoesNotContain("private-question-sentinel", log); Assert.DoesNotContain("private-answer-sentinel", log);
    }

    private sealed class RecordedLogger<T> : ILogger<T>
    {
        public List<string> Messages { get; } = [];
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
            => Messages.Add(formatter(state, exception));
    }

    [Fact]
    public async Task Attempt_timeout_is_persisted_and_does_not_create_an_answer()
    {
        var s = await fixture.Seed(); Guid chatId;
        await using (var db = fixture.Open())
        {
            var chats = fixture.Chats(db); chatId = (await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value.Id;
            await chats.SendAsync(s.Owner, chatId, new(Guid.NewGuid(), "вопрос", null, null), default);
        }
        fixture.Clock.Now = DateTimeOffset.UtcNow.AddSeconds(2);
        var o = new AssistantOptions { Enabled = true, Model = "test", ApiKey = "test", AttemptTimeoutSeconds = 10, MaxAttempts = 1, PollSeconds = 1 };
        using var services = Services(new Scripted(async (_, _, ct) => { await Task.Delay(Timeout.Infinite, ct); throw new InvalidOperationException(); }), o);
        using var worker = new AssistantWorker(services.GetRequiredService<IServiceScopeFactory>(), Options.Create(o), NullLogger<AssistantWorker>.Instance);
        await worker.StartAsync(default);
        try
        {
            using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(20));
            while (true)
            {
                await using var db = fixture.Open(); var run = await db.AssistantRuns.AsNoTracking().SingleAsync(r => r.ChatId == chatId, deadline.Token);
                if (run.Status == "failed") { Assert.Equal("assistant_timeout", run.ErrorCode); Assert.Equal(1, run.ModelCalls); break; }
                await Task.Delay(100, deadline.Token);
            }
        }
        finally { await worker.StopAsync(default); }
        await using var read = fixture.Open(); Assert.False(await read.ChatMessages.AnyAsync(m => m.ChatId == chatId && m.AuthorKind == "assistant"));
    }
}
