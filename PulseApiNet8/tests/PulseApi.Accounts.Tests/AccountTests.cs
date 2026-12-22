using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Application.Accounts;
using Application.Experiences.Commands.UpdateExperience;
using Application.Experiences.Commands.AssignWorkersToClientExperiences;
using Application.Managers.Commands.CreateManager;
using Application.Requests.Commands.UpdateRequest;
using Application.Services;
using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.EntityFrameworkCore.Metadata;
using WebApi.Services;
using Xunit;

namespace PulseApi.Accounts.Tests;

public class AccountTests(AccountFixture fixture) : IClassFixture<AccountFixture>
{
    [Fact]
    public async Task Archive_preserves_all_history_and_future_assignments()
    {
        var ids = await fixture.Scenario();
        using var client = fixture.Client();
        Assert.Equal(HttpStatusCode.OK, (await client.DeleteAsync($"/Workers/DeleteWorker?id={ids.Worker}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.DeleteAsync($"/Managers/DeleteManager?id={ids.Manager}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.DeleteAsync($"/Workers/DeleteWorker?id={ids.Worker}")).StatusCode);
        await using var db = fixture.OpenDb();
        var exp = await db.Experiences.Include(e => e.Workers).Include(e => e.Request).ThenInclude(r => r.Manager).SingleAsync(e => e.ExperienceId == ids.Experience);
        Assert.True(Assert.Single(exp.Workers).IsArchive);
        Assert.True(exp.Request.Manager.IsArchive);
        var report = await db.Reports.Include(r => r.Worker).SingleAsync(r => r.ReportId == ids.Report);
        Assert.Equal(ids.Worker, report.Worker.WorkerId);
        Assert.NotNull(await db.ManagerTasks.Include(t => t.AssigneeManager).SingleOrDefaultAsync(t => t.AssigneeManagerId == ids.Manager));
        Assert.False((await db.Admins.FindAsync(ids.Admin))!.IsActive);
        var snapshot = db.GetService<IMigrationsAssembly>().ModelSnapshot!.Model;
        var initialized = db.GetService<IModelRuntimeInitializer>().Initialize(snapshot, designTime: true);
        var model = db.GetService<IDesignTimeModel>().Model;
        var operations = db.GetService<IMigrationsModelDiffer>().GetDifferences(initialized.GetRelationalModel(), model.GetRelationalModel());
        Assert.True(operations.Count == 0, string.Join("\n", db.GetService<IMigrationsSqlGenerator>().Generate(operations, model).Select(c => c.CommandText)));
    }

    [Fact]
    public async Task Dictionaries_default_active_but_filters_and_accounts_can_include_archive()
    {
        var ids = await fixture.Scenario();
        await using (var db = fixture.OpenDb()) { await fixture.Accounts(db).ArchiveAsync("worker", ids.Worker, default); await fixture.Accounts(db).ArchiveAsync("manager", ids.Manager, default); }
        using var client = fixture.Client("Admin");
        var active = await client.GetFromJsonAsync<JsonElement[]>("/Workers/GetWorkerDTOList");
        Assert.DoesNotContain(active!, w => w.GetProperty("id").GetInt32() == ids.Worker);
        var all = await client.GetFromJsonAsync<JsonElement[]>("/Workers/GetWorkerDTOList?includeArchived=true");
        Assert.True(all!.Single(w => w.GetProperty("id").GetInt32() == ids.Worker).GetProperty("isArchive").GetBoolean());
        var managers = await client.GetFromJsonAsync<JsonElement[]>("/Managers/GetList?includeArchived=true");
        Assert.Contains(managers!, m => m.GetProperty("id").GetInt32() == ids.Manager && m.GetProperty("isArchive").GetBoolean());
        var list = await client.GetAsync("/Accounts?type=all&status=archived&page=1&pageSize=100");
        Assert.Equal(HttpStatusCode.OK, list.StatusCode);
        var page = await list.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Contains(page.GetProperty("items").EnumerateArray(), a => a.GetProperty("type").GetString() == "worker" && a.GetProperty("id").GetInt32() == ids.Worker);
        Assert.DoesNotContain("apiKey", await list.Content.ReadAsStringAsync());
    }

    [Theory]
    [InlineData("Admin")]
    [InlineData("Worker")]
    public async Task Readers_cannot_mutate_legacy_or_new_account_endpoints(string role)
    {
        using var client = fixture.Client(role);
        var endpoints = new[] { "/Workers/AddWorker", "/Managers/AddManager", "/Managers/1/Credentials", "/Managers/1/LinkAccount", "/Auth/register" };
        foreach (var endpoint in endpoints)
            Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsJsonAsync(endpoint, new { name = "Forbidden", login = "test", password = "password123", adminId = 1 })).StatusCode);
        foreach (var endpoint in new[] { "/Workers/UpdateWorker", "/Managers/UpdateManager", "/Managers/1/Credentials" })
            Assert.Equal(HttpStatusCode.Forbidden, (await client.PutAsJsonAsync(endpoint, new { id = 1, name = "Forbidden", login = "test" })).StatusCode);
        foreach (var endpoint in new[] { "/Workers/DeleteWorker?id=1", "/Managers/DeleteManager?id=1" })
            Assert.Equal(HttpStatusCode.Forbidden, (await client.DeleteAsync(endpoint)).StatusCode);
    }

    [Fact]
    public async Task Existing_archived_assignments_can_be_retained_removed_but_never_readded()
    {
        var ids = await fixture.Scenario();
        await using var db = fixture.OpenDb();
        await fixture.Accounts(db).ArchiveAsync("worker", ids.Worker, default);
        await fixture.Accounts(db).ArchiveAsync("manager", ids.Manager, default);
        var handler = new UpdateExperienceCommandHandler(db);
        await handler.Handle(new() { ExperienceId = ids.Experience, WorkersId = new[] { ids.Worker }, WorkPlan = "Retain history" }, default);
        Assert.Single((await db.Experiences.Include(e => e.Workers).SingleAsync(e => e.ExperienceId == ids.Experience)).Workers);
        await new UpdateRequestCommandHandler(db).Handle(new() { Id = ids.Request, ManagerId = ids.Manager, InternalInfo = "Retain manager" }, default);
        await handler.Handle(new() { ExperienceId = ids.Experience, WorkersId = Array.Empty<int>() }, default);
        await Assert.ThrowsAsync<AccountValidationException>(() => handler.Handle(new() { ExperienceId = ids.Experience, WorkersId = new[] { ids.Worker } }, default));
        await Assert.ThrowsAsync<AccountValidationException>(() => AccountRules.ResolveManagerAsync(db, ids.Manager, null, default));
    }

    [Fact]
    public async Task Bulk_assignment_rejects_invalid_ids_before_changing_relationships()
    {
        var ids = await fixture.Scenario();
        await using var db = fixture.OpenDb();
        var clientId = await db.Requests.Where(r => r.RequestId == ids.Request).Select(r => r.Client.ClientId).SingleAsync();
        var command = new AssignWorkersToClientExperiencesCommand { ClientId = clientId, WorkerIds = new[] { ids.Worker, int.MaxValue } };
        await Assert.ThrowsAsync<AccountValidationException>(() => new AssignWorkersToClientExperiencesCommandHandler(db).Handle(command, default));
        db.ChangeTracker.Clear();
        Assert.Equal(ids.Worker, Assert.Single((await db.Experiences.Include(e => e.Workers).SingleAsync(e => e.ExperienceId == ids.Experience)).Workers).WorkerId);
    }

    [Fact]
    public async Task New_manager_has_working_Admin_login_and_duplicate_login_rolls_back()
    {
        using var client = fixture.Client();
        var login = "manager-" + Guid.NewGuid().ToString("N");
        var result = await client.PostAsJsonAsync("/Managers/AddManager", new { name = "Same name", description = "", login, password = "password123" });
        Assert.Equal(HttpStatusCode.OK, result.StatusCode);
        Assert.DoesNotContain("apiKey", await result.Content.ReadAsStringAsync());
        var signedIn = await client.PostAsJsonAsync("/Auth/login", new { login, password = "password123" });
        Assert.Equal(HttpStatusCode.OK, signedIn.StatusCode);
        await using var db = fixture.OpenDb();
        var count = await db.Managers.CountAsync();
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsJsonAsync("/Managers/AddManager", new { name = "Other", login, password = "password123" })).StatusCode);
        Assert.Equal(count, await db.Managers.CountAsync());
        var manager = await db.Managers.Include(m => m.Admin).ThenInclude(a => a!.AdminRoles).ThenInclude(r => r.Role).SingleAsync(m => m.Admin!.Login == login);
        Assert.Equal("Admin", Assert.Single(manager.Admin!.AdminRoles).Role.Name);
    }

    [Fact]
    public async Task Credential_change_and_archive_revoke_access_and_refresh_immediately()
    {
        var ids = await fixture.Scenario();
        await using var db = fixture.OpenDb();
        var accounts = fixture.Accounts(db);
        var login = "login-" + Guid.NewGuid().ToString("N");
        var account = await accounts.CreateCredentialsAsync(ids.Manager, login, "password123", default);
        using var signedIn = fixture.Client("Admin", account.AdminId);
        Assert.Equal(HttpStatusCode.OK, (await signedIn.GetAsync("/Accounts")).StatusCode);
        await accounts.UpdateCredentialsAsync(ids.Manager, login, "changed123", default);
        Assert.Equal(HttpStatusCode.Unauthorized, (await signedIn.GetAsync("/Accounts")).StatusCode);
        using var versionOne = fixture.Client("Admin", account.AdminId, 1);
        Assert.Equal(HttpStatusCode.OK, (await versionOne.GetAsync("/Accounts")).StatusCode);
        using var root = fixture.Client();
        var tokens = await (await root.PostAsJsonAsync("/Auth/login", new { login, password = "changed123" })).Content.ReadFromJsonAsync<JsonElement>();
        await accounts.ArchiveAsync("manager", ids.Manager, default);
        Assert.Equal(HttpStatusCode.Unauthorized, (await versionOne.GetAsync("/Accounts")).StatusCode);
        var refresh = await root.PostAsJsonAsync("/Auth/refresh", new { accessToken = tokens.GetProperty("accessToken").GetString(), refreshToken = tokens.GetProperty("refreshToken").GetString() });
        Assert.Equal(HttpStatusCode.Unauthorized, refresh.StatusCode);
    }

    [Fact]
    public async Task Legacy_manager_can_link_once_without_changing_historical_id()
    {
        var ids = await fixture.Scenario();
        await using var db = fixture.OpenDb();
        var admin = new Admin { Login = Guid.NewGuid().ToString() };
        admin.AdminRoles.Add(new AdminRole { Admin = admin, Role = await db.Roles.SingleAsync(r => r.Name == "Admin") });
        db.Admins.Add(admin); await db.SaveChangesAsync();
        var service = fixture.Accounts(db);
        Assert.Contains(await service.CandidatesAsync(default), a => a.AdminId == admin.AdminId);
        var linked = await service.LinkAsync(ids.Manager, admin.AdminId, default);
        Assert.Equal(ids.Manager, linked.Id);
        Assert.Equal(admin.AdminId, linked.AdminId);
        await Assert.ThrowsAsync<AccountConflictException>(() => service.LinkAsync(ids.Manager, admin.AdminId, default));
        Assert.Equal(ids.Manager, await db.Requests.Where(r => r.RequestId == ids.Request).Select(r => r.Manager.ManagerId).SingleAsync());
    }

    [Fact]
    public async Task Duplicate_names_are_allowed_but_shared_identity_and_SuperAdmin_mutations_are_rejected()
    {
        await using var db = fixture.OpenDb();
        var name = Guid.NewGuid().ToString();
        db.Workers.AddRange(new Worker { Name = name }, new Worker { Name = name });
        var manager = new Manager { Name = name, AdminId = fixture.SuperId };
        db.Managers.Add(manager); await db.SaveChangesAsync();
        await Assert.ThrowsAsync<Application.Exceptions.NoAccessException>(() => fixture.Accounts(db).ArchiveAsync("manager", manager.ManagerId, default));
        db.Workers.Add(new Worker { Name = "Cannot share", AdminId = fixture.SuperId });
        await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
    }

    [Fact]
    public void Revocation_aborts_only_the_target_accounts_connections()
    {
        var registry = new AccountSessionRegistry(); var own = 0; var other = 0;
        registry.Add("first", 1, () => own++); registry.Add("second", 1, () => own++); registry.Add("other", 2, () => other++);
        registry.Disconnect(1); registry.Disconnect(1);
        Assert.Equal(2, own); Assert.Equal(0, other);
    }

    [Fact]
    public async Task Archived_employee_cannot_login_by_key_and_key_is_available_only_to_managers()
    {
        var ids = await fixture.Scenario();
        await using var db = fixture.OpenDb();
        var worker = await db.Workers.FindAsync(ids.Worker);
        using var root = fixture.Client();
        using var reader = fixture.Client("Admin");
        using var employee = fixture.Client("Worker", ids.Admin);
        Assert.Equal(HttpStatusCode.OK, (await reader.GetAsync($"/Workers/{ids.Worker}/ApiKey")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await employee.GetAsync($"/Workers/{ids.Worker}/ApiKey")).StatusCode);
        var key = worker!.ApiKey;
        var signIn = await root.PostAsJsonAsync("/Auth/login-worker", new { apiKey = key });
        Assert.Equal(HttpStatusCode.OK, signIn.StatusCode);
        await fixture.Accounts(db).ArchiveAsync("worker", ids.Worker, default);
        Assert.Equal(HttpStatusCode.Unauthorized, (await root.PostAsJsonAsync("/Auth/login-worker", new { apiKey = key })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await employee.GetAsync("/Workers/GetWorkerDTOList")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await reader.GetAsync($"/Workers/{ids.Worker}/ApiKey")).StatusCode);
    }

    [Fact]
    public async Task Archive_filters_do_not_disable_archive_filters_of_other_entities()
    {
        var ids = await fixture.Scenario();
        await using var db = fixture.OpenDb();
        await fixture.Accounts(db).ArchiveAsync("worker", ids.Worker, default);
        var exp = await db.Experiences.SingleAsync(e => e.ExperienceId == ids.Experience);
        exp.IsArchive = true;
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        Assert.False(await db.Experiences.AnyAsync(e => e.ExperienceId == ids.Experience));
        Assert.True(await db.Workers.AnyAsync(w => w.WorkerId == ids.Worker && w.IsArchive));
    }
}
