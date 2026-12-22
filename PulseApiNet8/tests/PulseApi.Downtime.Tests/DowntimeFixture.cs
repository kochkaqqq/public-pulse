using System.IdentityModel.Tokens.Jwt;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Text;
using Application.Interfaces;
using Application.WorkerDowntimes.Commands.StartWorkerDowntime;
using Domain;
using Domain.DTO.Realtime;
using MediatR;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.IdentityModel.Tokens;
using Npgsql;
using WebApi.Controllers;
using WebApi.Services;
using Xunit;
using Db = Office.DataBase.ApplicationContext;

namespace PulseApi.Downtime.Tests;

public sealed class DowntimeFixture : IAsyncLifetime
{
    private const string Secret = "downtime-regression-tests-only-signing-key-64-characters-long-12345";
    private IHost host = null!;
    private string connection = null!;
    public int OwnWorkerId { get; private set; }
    public int OtherWorkerId { get; private set; }
    public int OwnAdminId { get; private set; }
    public int OtherAdminId { get; private set; }
    public int ManagerAdminId { get; private set; }
    public ChangeProbe Probe { get; private set; } = null!;

    public Db OpenDb() => new(new DbContextOptionsBuilder<Db>().UseNpgsql(connection).Options);

    public async Task InitializeAsync()
    {
        AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);
        // Never reads application configuration or connects to the application's database.
        var config = new NpgsqlConnectionStringBuilder
        {
            Host = "127.0.0.1", Port = 55439, Username = "downtime_test",
            Database = "downtime_test_" + Guid.NewGuid().ToString("N")
        };
        connection = config.ConnectionString;
        Probe = new ChangeProbe(OpenDb);
        await using (var db = OpenDb())
        {
            await db.Database.EnsureCreatedAsync();
            var own = new Admin { Login = "downtime-own" };
            var other = new Admin { Login = "downtime-other" };
            var ownWorker = new Worker { Name = "Own", Admin = own };
            var otherWorker = new Worker { Name = "Other", Admin = other };
            db.Workers.AddRange(ownWorker, otherWorker);
            var manager = new Manager { Name = "Shift manager", Admin = new Admin { Login = "shift-manager" } };
            db.Managers.Add(manager);
            await db.SaveChangesAsync();
            OwnWorkerId = ownWorker.WorkerId;
            OtherWorkerId = otherWorker.WorkerId;
            OwnAdminId = own.AdminId;
            OtherAdminId = other.AdminId;
            ManagerAdminId = manager.AdminId!.Value;
        }
        host = await new HostBuilder().ConfigureWebHost(web => web.UseTestServer()
            .ConfigureServices(services =>
            {
                services.AddLogging();
                services.AddDbContext<Db>(options => options.UseNpgsql(connection));
                services.AddScoped<IDbContext>(sp => sp.GetRequiredService<Db>());
                services.AddSingleton<IRealtimeNotifier>(Probe);
                services.AddHttpContextAccessor();
                services.AddScoped<IWorkerShiftAccess, WorkerShiftAccess>();
                services.AddMediatR(c => c.RegisterServicesFromAssembly(typeof(StartWorkerDowntimeCommand).Assembly));
                services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(options =>
                {
                    options.TokenValidationParameters = new TokenValidationParameters
                    {
                        ValidateIssuer = false, ValidateAudience = false,
                        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(Secret))
                    };
                });
                services.AddAuthorization();
                services.AddControllers().AddApplicationPart(typeof(WorkerDowntimesController).Assembly)
                    .AddJsonOptions(o => o.JsonSerializerOptions.ReferenceHandler = System.Text.Json.Serialization.ReferenceHandler.IgnoreCycles)
                    .AddControllersAsServices();
                // Only the two shift actions are exercised; their unrelated external services stay unused.
                services.AddTransient(sp => new ReportsController(sp.GetRequiredService<IMediator>(),
                    NullLogger<ReportsController>.Instance, sp.GetRequiredService<IDbContext>(), null!, null!, null!, null!));
            })
            .Configure(app =>
            {
                app.UseRouting();
                app.UseAuthentication();
                app.UseAuthorization();
                app.UseEndpoints(e => e.MapControllers());
            })).StartAsync();
    }

    public HttpClient Client(string? role = "Worker", int? adminId = null)
    {
        var client = host.GetTestClient();
        if (role != null)
        {
            var jwt = new JwtSecurityToken(claims: new[]
            {
                new Claim("adminId", (adminId ?? OwnAdminId).ToString()), new Claim(ClaimTypes.Role, role)
            }, expires: DateTime.UtcNow.AddMinutes(5), signingCredentials: new SigningCredentials(
                new SymmetricSecurityKey(Encoding.UTF8.GetBytes(Secret)), SecurityAlgorithms.HmacSha256));
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", new JwtSecurityTokenHandler().WriteToken(jwt));
        }
        return client;
    }

    public async Task<int> NewExperience(bool ownAssigned = true, bool started = true)
    {
        await using var db = OpenDb();
        var workers = await db.Workers.Where(w => ownAssigned || w.WorkerId == OtherWorkerId).ToListAsync();
        var exp = new Experience
        {
            Date = DateTime.Today, Workers = workers,
            Request = new Request
            {
                Date = DateTime.Today,
                Client = new Domain.Client { Name = Guid.NewGuid().ToString(), CreatedDate = DateTime.Now },
                Manager = new Manager { Name = Guid.NewGuid().ToString() }
            }
        };
        db.Experiences.Add(exp);
        if (started)
            foreach (var w in workers)
                exp.WorkerReportInfos.Add(new WorkerReportInfo { WorkerId = w.WorkerId, TimeStart = DateTime.Now.AddHours(-4) });
        await db.SaveChangesAsync();
        return exp.ExperienceId;
    }

    public async Task DisposeAsync()
    {
        if (host != null) { await host.StopAsync(); host.Dispose(); }
        if (connection == null) return;
        NpgsqlConnection.ClearAllPools();
        await using var db = OpenDb();
        await db.Database.EnsureDeletedAsync();
    }
}

public sealed class ChangeProbe(Func<Db> openDb) : IRealtimeNotifier
{
    public System.Collections.Concurrent.ConcurrentQueue<(int ExperienceId, List<WorkerDowntime> Downtimes)> Snapshots { get; } = new();

    public async Task NotifyEntityChangesAsync(IEnumerable<EntityChangeEvent> changes, CancellationToken cancellationToken = default)
    {
        foreach (var change in changes) await NotifyEntityChangeAsync(change, cancellationToken);
    }

    public async Task NotifyEntityChangeAsync(EntityChangeEvent change, CancellationToken cancellationToken = default)
    {
        if (change.EntityType != "experiences" || !change.EntityId.HasValue) return;
        await using var db = openDb();
        Snapshots.Enqueue((change.EntityId.Value, await db.WorkerDowntimes.AsNoTracking()
            .Where(d => d.ExperienceId == change.EntityId).ToListAsync(cancellationToken)));
    }
}
