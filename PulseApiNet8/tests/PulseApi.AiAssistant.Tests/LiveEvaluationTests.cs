using Application.AiAssistant;
using Application.AiAssistant.Commands;
using Application.Chats;
using Application.Interfaces;
using Domain.Chats;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using WebApi.Services;
using Xunit;
using Xunit.Abstractions;

namespace PulseApi.AiAssistant.Tests;

// Explicit opt-in only: never uses application secrets or a production database.
public sealed class LiveAiFactAttribute : FactAttribute
{
    public LiveAiFactAttribute()
    {
        if (Environment.GetEnvironmentVariable("PULSE_AI_LIVE") != "1"
            || string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("OPENAI_API_KEY"))
            || string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("PULSE_AI_LIVE_MODEL")))
            Skip = "Set PULSE_AI_LIVE=1, OPENAI_API_KEY and PULSE_AI_LIVE_MODEL for paid API evaluation.";
    }
}

public sealed class LiveEvaluationTests(ITestOutputHelper output)
{
    [LiveAiFact]
    public async Task Thirty_synthetic_questions_have_at_least_90_percent_recall_at_five()
    {
        var fixture = new AssistantFixture(); await fixture.InitializeAsync();
        try
        {
            var s = await fixture.Seed(true);
            fixture.Clock.Now = new(2026, 11, 2, 9, 0, 0, TimeSpan.Zero);
            string clientName;
            await using (var read = fixture.Open()) clientName = await read.Clients.IgnoreQueryFilters().Where(c => c.ClientId == s.ClientId).Select(c => c.Name).SingleAsync();
            var o = new AssistantOptions {
                Enabled = true, Model = Environment.GetEnvironmentVariable("PULSE_AI_LIVE_MODEL")!, ApiKey = Environment.GetEnvironmentVariable("OPENAI_API_KEY")!,
                BaseUrl = Environment.GetEnvironmentVariable("PULSE_AI_LIVE_BASE_URL") ?? "https://api.openai.com/v1/",
                ResponsesPath = Environment.GetEnvironmentVariable("PULSE_AI_LIVE_RESPONSES_PATH") ?? "responses",
                IncludeEncryptedReasoning = Environment.GetEnvironmentVariable("PULSE_AI_LIVE_INCLUDE_ENCRYPTED_REASONING") != "false"
            };
            var services = new ServiceCollection(); services.AddLogging();
            services.AddSingleton<IOptions<AssistantOptions>>(Options.Create(o)); services.AddSingleton<TimeProvider>(fixture.Clock);
            services.AddScoped<IDbContext>(_ => fixture.Open()); services.AddScoped<ChatAccessPolicy>(); services.AddScoped<ChatService>();
            services.AddSingleton<IChatEventPublisher>(fixture.Events); services.AddScoped<AssistantOrchestrator>();
            services.AddMediatR(c => c.RegisterServicesFromAssembly(typeof(AssistantOrchestrator).Assembly));
            services.AddHttpClient<IAiModelClient, OpenAiModelClient>(c => c.Timeout = Timeout.InfiniteTimeSpan).RemoveAllLoggers();
            using var provider = services.BuildServiceProvider();
            var experiences = new[] {
                "Найди выезд, где меняли фильтры, примерно два месяца назад. Были Иванов и Кузнецов.",
                "Покажи выезд с заменой фильтров в сентябре 2026 года.",
                "Ищу обслуживание вентиляции: меняли фильтрующие элементы.",
                "Найди выезд за 2 сентября 2026 года.",
                "На каком выезде Иванов менял фильтры?",
                "Найди выезд, на котором зарегистрировано участие Кузнецова.",
                "Покажи архивный выезд с заменой фильтров.",
                "Найди выезд, где использовали фильтр ФВ.",
                "Ищу выезд с планом проверки насоса.",
                "На каком выезде очищали решётки?",
                "Найди выезд с простоем из-за ожидания пропуска.",
                "Найди выезд с комментарием проверки «Работы приняты».",
                "Покажи выезд, где в чек-листе был перепад давления.",
                "Найди сентябрьский выезд по вентиляции.",
                "Ищу замену фильтров за период с 1 августа по 31 октября 2026.",
                "Покажи выезд с Ивановым и зарегистрированным участием Кузнецова.",
                "Найди выезд, в отчёте которого есть замена фильтрующих элементов.",
                "Покажи выезд примерно в начале сентября.",
                $"Покажи подробности выезда #{s.ExperienceId}.",
                $"Найди выезд по заявке #{s.RequestId}."
            }.Select(q => (Question: $"Клиент: {clientName}. {q}", Type: "experience", Id: s.ExperienceId));
            var requests = new[] { "Найди заявку на обслуживание вентиляции.", "Покажи августовскую заявку.", "Найди архивную заявку.", "Какая заявка была 30 августа 2026?", $"Покажи заявку #{s.RequestId}." }
                .Select(q => (Question: $"Клиент: {clientName}. {q}", Type: "request", Id: s.RequestId));
            var clients = new[] { $"Найди клиента {clientName}.", $"Покажи адрес клиента {clientName}.", $"Покажи архивного клиента {clientName}.", $"Найди карточку клиента #{s.ClientId}.", $"Какой адрес у объекта {clientName}? Верни ссылку на клиента." }
                .Select(q => (Question: q, Type: "client", Id: s.ClientId));
            var cases = experiences.Concat(requests).Concat(clients).ToArray(); Assert.Equal(30, cases.Length);
            var hits = 0; var failures = new List<string>();
            foreach (var c in cases)
            {
                using var scope = provider.CreateScope(); var chats = scope.ServiceProvider.GetRequiredService<ChatService>();
                var db = scope.ServiceProvider.GetRequiredService<IDbContext>();
                var chat = (await chats.ResolveAsync(s.Owner, ChatKinds.Assistant, null, default)).Value;
                var question = (await chats.SendAsync(s.Owner, chat.Id, new(Guid.NewGuid(), c.Question, null, null), default)).Value;
                var lease = new AssistantLease(question.AssistantRunId!.Value, chat.Id, question.Id, Guid.NewGuid(), s.Owner);
                using var budget = new CancellationTokenSource(TimeSpan.FromSeconds(120));
                try
                {
                    var answer = await scope.ServiceProvider.GetRequiredService<AssistantOrchestrator>().ExecuteAsync(lease, budget.Token);
                    if (answer.References.Take(5).Any(r => r.EntityType == c.Type && r.EntityId == c.Id)) hits++;
                    else failures.Add(c.Question);
                }
                catch (Exception e) { failures.Add($"{c.Question}: {e.GetType().Name}"); }
                // Release the synthetic question's queue slot; the hosted worker is intentionally not started.
                var run = await db.AssistantRuns.SingleAsync(r => r.Id == lease.RunId); run.Status = "cancelled";
                await db.SaveChangesAsync(default);
            }
            output.WriteLine($"Synthetic recall@5: {hits}/{cases.Length}. Model: {o.Model}");
            foreach (var failure in failures) output.WriteLine(failure);
            Assert.True(hits >= 27, $"Recall@5 {hits}/30 is below 90%. See test output.");
        }
        finally { await fixture.DisposeAsync(); }
    }
}
