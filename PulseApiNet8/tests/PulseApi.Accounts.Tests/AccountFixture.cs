using System.Net.Http.Headers;
using System.Text;
using Application.Accounts;
using Application.Interfaces;
using Application.Services;
using Domain;
using MediatR;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.IdentityModel.Tokens;
using WebApi.Controllers;
using WebApi.Models;
using WebApi.Services;
using Xunit;
using Db = Office.DataBase.ApplicationContext;

namespace PulseApi.Accounts.Tests;

public sealed class AccountFixture : IAsyncLifetime
{
    public const string Secret = "account-management-tests-only-signing-key-with-64-characters-1234567";
    private readonly string connection = $"Host=127.0.0.1;Port=55440;Username=account_test;Database=account_test_{Guid.NewGuid():N}";
    private IHost host = null!;
    public int SuperId { get; private set; }
    public int ReaderId { get; private set; }
    public TestClock Clock { get; } = new();
    public TokenService Tokens { get; } = new(new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> {
        ["Jwt:Secret"] = Secret, ["Jwt:Issuer"] = "account-tests", ["Jwt:Audience"] = "account-tests"
    }).Build());
    public Db OpenDb() => new(new DbContextOptionsBuilder<Db>().UseNpgsql(connection).Options);
    public AccountService Accounts(Db db) => new(db, new PasswordHasher(), new AccountSessionRegistry());

    public async Task InitializeAsync()
    {
        AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);
        await using (var db = OpenDb())
        {
            await db.Database.EnsureCreatedAsync();
            // Exercise the actual upgrade against the preceding account schema,
            // without depending on historical unrelated migrations or application data.
            await db.Database.ExecuteSqlRawAsync("""
                ALTER TABLE public."Admins" DROP COLUMN "SessionVersion";
                ALTER TABLE public."WorkerDowntime" ALTER COLUMN "Reason" TYPE character varying(200);
                ALTER TABLE public."WorkerDowntime" ALTER COLUMN "Comment" TYPE character varying(1000);
                DROP INDEX public."IX_Workers_Name"; CREATE UNIQUE INDEX "IX_Workers_Name" ON public."Workers" ("Name");
                DROP INDEX public."IX_Managers_Name"; CREATE UNIQUE INDEX "IX_Managers_Name" ON public."Managers" ("Name");
                DROP INDEX public."IX_Workers_AdminId"; CREATE INDEX "IX_Workers_AdminId" ON public."Workers" ("AdminId");
                DROP INDEX public."IX_Managers_AdminId"; CREATE INDEX "IX_Managers_AdminId" ON public."Managers" ("AdminId");
                """);
            var migration = new Pulse.DataBase.Migrations.AccountManagement();
            var commands = db.GetService<IMigrationsSqlGenerator>().Generate(migration.UpOperations, db.Model);
            await using var transaction = await db.Database.BeginTransactionAsync();
            foreach (var command in commands) await db.Database.ExecuteSqlRawAsync(command.CommandText);
            await transaction.CommitAsync();
            var adminRole = new Role { Name = "Admin" };
            var superRole = new Role { Name = "SuperAdmin" };
            db.Roles.AddRange(adminRole, superRole, new Role { Name = "Worker" });
            var super = new Admin { Login = "accounts-super" };
            var reader = new Admin { Login = "accounts-reader" };
            super.AdminRoles.Add(new AdminRole { Admin = super, Role = superRole });
            reader.AdminRoles.Add(new AdminRole { Admin = reader, Role = adminRole });
            db.Admins.AddRange(super, reader);
            await db.SaveChangesAsync();
            SuperId = super.AdminId; ReaderId = reader.AdminId;
        }
        host = await new HostBuilder().ConfigureWebHost(web => web.UseTestServer().ConfigureServices(services =>
        {
            services.AddLogging();
            services.AddDbContext<Db>(o => o.UseNpgsql(connection));
            services.AddScoped<IDbContext>(sp => sp.GetRequiredService<Db>());
            services.AddScoped<AccountService>();
            services.AddScoped<Application.Experiences.WorkAssessments.WorkAssessmentService>();
            services.AddScoped<IPasswordHasher, PasswordHasher>();
            services.AddSingleton<AccountSessionRegistry>();
            services.AddSingleton<IAccountSessionRevoker>(sp => sp.GetRequiredService<AccountSessionRegistry>());
            services.AddSingleton<ITokenService>(Tokens);
            services.AddSingleton<IS3Service>(new UnusedS3Service());
            services.AddScoped<RequestExcelGeneratorService>();
            services.AddScoped<ActGeneratorService>();
            services.AddScoped<IEmailService, Application.Services.EmailService>();
            services.AddSingleton<TimeProvider>(Clock);
            services.AddMediatR(c => c.RegisterServicesFromAssembly(typeof(GetAccountsQuery).Assembly));
            services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(options =>
            {
                options.TokenValidationParameters = new TokenValidationParameters {
                    ValidIssuer = "account-tests", ValidAudience = "account-tests",
                    IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(Secret))
                };
                options.Events = new JwtBearerEvents { OnTokenValidated = async c => {
                    if (!await AccountTokenValidation.IsValidAsync(c.HttpContext.RequestServices.GetRequiredService<IDbContext>(), c.Principal, default))
                        c.Fail("revoked");
                } };
            });
            services.AddAuthorization();
            services.AddControllers(o => o.Filters.Add<AccountExceptionFilter>()).AddApplicationPart(typeof(AccountsController).Assembly)
                .AddJsonOptions(o => o.JsonSerializerOptions.ReferenceHandler = System.Text.Json.Serialization.ReferenceHandler.IgnoreCycles);
        }).Configure(app => { app.UseRouting(); app.UseAuthentication(); app.UseAuthorization(); app.UseEndpoints(e => e.MapControllers()); })).StartAsync();
    }

    public HttpClient Client(string role = "SuperAdmin", int? id = null, int version = 0)
    {
        var client = host.GetTestClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer",
            Tokens.GenerateAccessToken(id ?? (role == "SuperAdmin" ? SuperId : ReaderId), "tests", new[] { role }, version));
        return client;
    }

    public async Task<(int Worker, int Manager, int Experience, int Request, int Report, int Admin)> Scenario(
        DateTime? experienceDate = null, bool createReport = true)
    {
        await using var db = OpenDb();
        var worker = new Worker { Name = "Employee " + Guid.NewGuid(), ApiKey = Guid.NewGuid().ToString(), Admin = new Admin { Login = Guid.NewGuid().ToString() } };
        var manager = new Manager { Name = "Manager " + Guid.NewGuid(), ApiKey = Guid.NewGuid().ToString() };
        var req = new Request { Date = DateTime.Now, Manager = manager, Client = new Domain.Client { Name = Guid.NewGuid().ToString(), CreatedDate = DateTime.Now } };
        var exp = new Experience { Request = req, Workers = new List<Worker> { worker }, Date = experienceDate ?? DateTime.Today.AddDays(5) };
        db.Experiences.Add(exp);
        await db.SaveChangesAsync();
        var report = new Report { Experience = exp, Worker = worker, Date = DateTime.Now, UpdateOn = DateTime.Now, MediaIds = Array.Empty<string>() };
        if (createReport)
            db.Reports.Add(report);
        db.ManagerTasks.Add(new ManagerTask { CreatorManager = manager, AssigneeManager = manager, Deadline = DateTime.Now.AddDays(1) });
        await db.SaveChangesAsync();
        return (worker.WorkerId, manager.ManagerId, exp.ExperienceId, req.RequestId, report.ReportId, worker.AdminId!.Value);
    }

    public async Task DisposeAsync()
    {
        if (host != null) { await host.StopAsync(); host.Dispose(); }
        await using var db = OpenDb();
        await db.Database.EnsureDeletedAsync();
    }

    public sealed class TestClock : TimeProvider
    {
        public DateTimeOffset UtcNow { get; set; } = new(2026, 11, 12, 19, 15, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => UtcNow;
    }

    private sealed class UnusedS3Service : IS3Service
    {
        public Task<string> UploadFileAsync(Stream fileStream, string fileName) => throw new NotSupportedException();
        public Task<string> GeneratePresignedDownloadUrl(string s3Key) => throw new NotSupportedException();
        public Task DeleteFileAsync(string s3Key) => throw new NotSupportedException();
        public Task<byte[]> DownloadFileAsync(string s3Key) => throw new NotSupportedException();
    }
}
