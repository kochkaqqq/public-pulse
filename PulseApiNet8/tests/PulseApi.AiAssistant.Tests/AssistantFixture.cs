using Application.AiAssistant;
using Application.AiAssistant.Commands;
using Application.Chats;
using Domain;
using Domain.Chats;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Office.DataBase;
using Office.DataBase.Configuration;
using Xunit;

namespace PulseApi.AiAssistant.Tests;

public sealed class AssistantFixture : IAsyncLifetime
{
    private readonly string connection = $"Host=127.0.0.1;Port={int.Parse(Environment.GetEnvironmentVariable("PULSE_TEST_POSTGRES_PORT") ?? "55441")};Username=realtime_test;Database=assistant_test_{Guid.NewGuid():N}";
    public ApplicationContext Open() => new(new DbContextOptionsBuilder<ApplicationContext>().UseNpgsql(connection).Options);
    public static IOptions<AssistantOptions> Options(bool enabled = true) => Microsoft.Extensions.Options.Options.Create(new AssistantOptions { Enabled = enabled, Model = "test-model", ApiKey = "test-key" });
    public FakeClock Clock { get; } = new();
    public Events Events { get; } = new();
    public ChatService Chats(ApplicationContext db, bool enabled = true) => new(db, new(db), Events, Options(enabled));
    public AssistantRunCommandHandlers Runs(ApplicationContext db) => new(db, new(db), Events, Options(), Clock);

    public async Task InitializeAsync()
    {
        AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);
        await using var db = Open(); await db.Database.EnsureCreatedAsync();
        await db.Database.ExecuteSqlRawAsync(AssistantSearchSql.Functions);
        await db.Database.ExecuteSqlRawAsync(AssistantSearchSql.Indexes);
    }
    public async Task DisposeAsync() { await using var db = Open(); await db.Database.EnsureDeletedAsync(); }

    public async Task<Scene> Seed(bool archive = false)
    {
        await using var db = Open();
        var owner = new Admin { Login = Guid.NewGuid().ToString("N") };
        var other = new Admin { Login = Guid.NewGuid().ToString("N") };
        var a = new Worker { Name = "Иванов Иван", Admin = owner };
        var b = new Worker { Name = "Кузнецов Пётр", Admin = other };
        var exp = new Experience { Date = new DateTime(2026, 9, 2), Workers = [a], DoneWork = "Заменены фильтры вентиляции", UsedMaterials = "Фильтр ФВ 2 шт.",
            WorkPlan = "Проверить насос", IsArchive = archive,
            Request = new Request { Date = new DateTime(2026, 8, 30), ReasonRequest = "Обслуживание вентиляции", IsArchive = archive,
                Client = new Client { Name = "ТЦ Ромашка " + Guid.NewGuid().ToString("N"), Address = "Ленина 1", CreatedDate = DateTime.Now, IsArchive = archive },
                Manager = new Manager { Name = "Диспетчер" } },
            WorkerReportInfos = [new() { Worker = b, TimeStart = new DateTime(2026, 9, 2, 10, 0, 0), Location = "На объекте",
                Downtimes = [new() { TimeStart = new DateTime(2026, 9, 2, 10, 0, 0), Reason = "Ожидание пропуска", WorkerId = 0 }] }],
            CheckList = new() { Items = [new() { Name = "Перепад давления", Value = "100 Па" }] },
            AdditionalWork = new() { Description = "Очистка решёток" }
        };
        // Composite downtime foreign keys need the generated worker ID; add after the first save.
        exp.WorkerReportInfos.Single().Downtimes.Clear();
        exp.Report = new Report { MediaIds = [], Experience = exp, Worker = a, Date = exp.Date, DoneWork = "Замена фильтрующих элементов", IsArchive = archive,
            ReportReview = new() { Comment = "Работы приняты" } };
        db.Experiences.Add(exp); await db.SaveChangesAsync();
        var info = exp.WorkerReportInfos.Single();
        info.Downtimes.Add(new() { WorkerId = b.WorkerId, ExperienceId = exp.ExperienceId, TimeStart = new DateTime(2026, 9, 2, 10, 0, 0), Reason = "Ожидание пропуска" });
        await db.SaveChangesAsync();
        return new(new(owner.AdminId, 0), new(other.AdminId, 0), exp.ExperienceId, exp.Request.Client.ClientId, exp.Request.RequestId, a.WorkerId, b.WorkerId);
    }
    public record Scene(ChatActor Owner, ChatActor Other, int ExperienceId, int ClientId, int RequestId, int Ivanov, int Kuznetsov);
}

public sealed class FakeClock : TimeProvider
{
    public DateTimeOffset Now { get; set; } = DateTimeOffset.UtcNow.AddSeconds(1);
    public override DateTimeOffset GetUtcNow() => Now;
}
public sealed class Events : IChatEventPublisher
{
    public List<ChatChange> Changes { get; } = [];
    public Func<ChatChange, Task>? OnEvent { get; set; }
    public async Task PublishAsync(ChatChange change) { Changes.Add(change); if (OnEvent != null) await OnEvent(change); }
}
