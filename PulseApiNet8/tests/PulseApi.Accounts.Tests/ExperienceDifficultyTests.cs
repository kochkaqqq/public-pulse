using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Domain.enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Pulse.DataBase.Migrations;
using Xunit;

namespace PulseApi.Accounts.Tests;

public class ExperienceDifficultyTests(AccountFixture fixture) : IClassFixture<AccountFixture>
{
    [Fact]
    public async Task Migrations_preserve_existing_difficulty_when_changing_the_database_default()
    {
        var scenario = await fixture.Scenario();
        await using var db = fixture.OpenDb();
        await using var transaction = await db.Database.BeginTransactionAsync();
        var migration = new AddExperienceDifficultyType();
        var sqlGenerator = db.GetService<IMigrationsSqlGenerator>();

        foreach (var command in sqlGenerator.Generate(migration.DownOperations.Concat(migration.UpOperations).ToArray(), db.Model))
            await db.Database.ExecuteSqlRawAsync(command.CommandText);

        var upgrade = new DefaultExperienceDifficultyNoSurcharge();
        foreach (var command in sqlGenerator.Generate(upgrade.UpOperations, db.Model))
            await db.Database.ExecuteSqlRawAsync(command.CommandText);

        var difficulty = db.Experiences.Where(e => e.ExperienceId == scenario.Experience).Select(e => e.DifficultyType);
        Assert.Equal(ExperienceDifficultyType.Simple, await difficulty.SingleAsync());

        await db.Database.ExecuteSqlInterpolatedAsync(
            $"""UPDATE public."Experiences" SET "DifficultyType" = DEFAULT WHERE "ExperienceId" = {scenario.Experience}""");
        Assert.Equal(ExperienceDifficultyType.NoSurcharge, await difficulty.SingleAsync());
    }

    [Fact]
    public async Task Create_update_and_filter_preserve_the_numeric_difficulty_contract()
    {
        var scenario = await fixture.Scenario();
        using var client = fixture.Client();
        await using var db = fixture.OpenDb();
        var clientId = await db.Requests.Where(r => r.RequestId == scenario.Request).Select(r => r.Client.ClientId).SingleAsync();
        var date = new DateTime(2031, 2, 10);

        using var created = await client.PostAsJsonAsync("/Experiences/AddExperience",
            new { requestId = scenario.Request, workersId = new[] { scenario.Worker }, date });
        created.EnsureSuccessStatusCode();
        var experience = await created.Content.ReadFromJsonAsync<JsonElement>();
        var experienceId = experience.GetProperty("experienceId").GetInt32();
        Assert.Equal(4, experience.GetProperty("difficultyType").GetInt32());
        Assert.Equal(ExperienceDifficultyType.NoSurcharge,
            await db.Experiences.Where(e => e.ExperienceId == experienceId).Select(e => e.DifficultyType).SingleAsync());

        using var update = await client.PutAsJsonAsync("/Experiences/UpdateExperience", new { experienceId, difficultyType = 1 });
        update.EnsureSuccessStatusCode();
        using var partial = await client.PutAsJsonAsync("/Experiences/UpdateExperience", new { experienceId, workPlan = "service" });
        partial.EnsureSuccessStatusCode();
        var updated = await client.GetFromJsonAsync<JsonElement>($"/Experiences/GetExperience?id={experienceId}");
        Assert.Equal(1, updated.GetProperty("difficultyType").GetInt32());

        using var combined = await client.PostAsJsonAsync("/Requests/AddRequestWithExperience", new
        {
            clientId, date, managerId = scenario.Manager, workersId = new[] { scenario.Worker }, difficultyType = 3
        });
        combined.EnsureSuccessStatusCode();
        var combinedId = (await combined.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("experienceId").GetInt32();
        Assert.Equal(ExperienceDifficultyType.Commissioning,
            await db.Experiences.Where(e => e.ExperienceId == combinedId).Select(e => e.DifficultyType).SingleAsync());

        using var combinedWithDefaultDifficulty = await client.PostAsJsonAsync("/Requests/AddRequestWithExperience", new
        {
            clientId, date = date.AddDays(-1), managerId = scenario.Manager, workersId = new[] { scenario.Worker }
        });
        combinedWithDefaultDifficulty.EnsureSuccessStatusCode();
        var combinedDefaultId = (await combinedWithDefaultDifficulty.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("experienceId").GetInt32();
        Assert.Equal(ExperienceDifficultyType.NoSurcharge,
            await db.Experiences.Where(e => e.ExperienceId == combinedDefaultId).Select(e => e.DifficultyType).SingleAsync());

        using var earlier = await client.PostAsJsonAsync("/Experiences/AddExperience", new
        {
            requestId = scenario.Request, workersId = new[] { scenario.Worker }, date = date.AddDays(-1), difficultyType = 1
        });
        earlier.EnsureSuccessStatusCode();
        using var simpleOnDate = await client.PostAsJsonAsync("/Experiences/AddExperience",
            new { requestId = scenario.Request, workersId = new[] { scenario.Worker }, date, difficultyType = 0 });
        simpleOnDate.EnsureSuccessStatusCode();
        var simpleId = (await simpleOnDate.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("experienceId").GetInt32();
        Assert.Equal(ExperienceDifficultyType.Simple,
            await db.Experiences.Where(e => e.ExperienceId == simpleId).Select(e => e.DifficultyType).SingleAsync());

        using var filtered = await client.PostAsJsonAsync("/Experiences/GetList", new
        {
            page = 1, pageEntityCount = 1, experienceFilter = new { difficultyTypes = new[] { 1, 3 }, fromDate = date }
        });
        filtered.EnsureSuccessStatusCode();
        var page = await filtered.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(2, page.GetProperty("item2").GetInt32());
        Assert.Equal(combinedId, Assert.Single(page.GetProperty("item1").EnumerateArray()).GetProperty("experienceId").GetInt32());

        using var cleared = await client.PostAsJsonAsync("/Experiences/GetList", new
        {
            experienceFilter = new { difficultyTypes = Array.Empty<int>(), fromDate = date }
        });
        cleared.EnsureSuccessStatusCode();
        Assert.Equal(3, (await cleared.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("item2").GetInt32());

        using var invalid = await client.PutAsJsonAsync("/Experiences/UpdateExperience", new { experienceId, difficultyType = 5 });
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        using var invalidFilter = await client.PostAsJsonAsync("/Experiences/GetList", new { experienceFilter = new { difficultyTypes = new[] { 5 } } });
        Assert.Equal(HttpStatusCode.BadRequest, invalidFilter.StatusCode);
    }
}
