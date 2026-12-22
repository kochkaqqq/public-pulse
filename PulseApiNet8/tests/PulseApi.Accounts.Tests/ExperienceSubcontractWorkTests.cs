using System.Net.Http.Json;
using System.Text.Json;
using Domain.DTO.Requests;
using Domain.enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Pulse.DataBase.Migrations;
using Xunit;

namespace PulseApi.Accounts.Tests;

public sealed class ExperienceSubcontractWorkTests(AccountFixture fixture) : IClassFixture<AccountFixture>
{
    [Fact]
    public async Task Migration_defaults_existing_visits_to_not_subcontracted()
    {
        var scenario = await fixture.Scenario();
        await using var db = fixture.OpenDb();
        await using var transaction = await db.Database.BeginTransactionAsync();
        var visit = await db.Experiences.SingleAsync(e => e.ExperienceId == scenario.Experience);
        visit.Garant = true;
        visit.IsSubcontractWork = true;
        await db.SaveChangesAsync();

        var migration = new AddExperienceSubcontractWork();
        var generator = db.GetService<IMigrationsSqlGenerator>();
        foreach (var command in generator.Generate(migration.DownOperations.Concat(migration.UpOperations).ToArray(), db.Model))
            await db.Database.ExecuteSqlRawAsync(command.CommandText);

        await db.Entry(visit).ReloadAsync();
        Assert.True(visit.Garant);
        Assert.False(visit.IsSubcontractWork);
    }

    [Fact]
    public async Task Create_and_update_use_effective_warranty_and_preserve_the_hidden_value()
    {
        var date = new DateTime(2035, 4, 10);
        var scenario = await fixture.Scenario(date);
        var guaranteeScenario = await fixture.Scenario(date);
        await using var db = fixture.OpenDb();
        var request = await db.Requests.Include(r => r.Client).SingleAsync(r => r.RequestId == guaranteeScenario.Request);
        request.RequestType = RequestType.Guarantee;
        await db.SaveChangesAsync();

        using var client = fixture.Client();
        var selection = (await client.GetFromJsonAsync<RequestSelectionDTO[]>("/Requests/GetSelectionList"))!;
        Assert.Equal(RequestType.Guarantee, Assert.Single(selection, row => row.RequestId == request.RequestId).RequestType);

        var workersId = new[] { scenario.Worker };
        var ordinary = await CreateVisit(scenario.Request);
        AssertFlags(ordinary, garant: false, subcontract: false);
        var guaranteed = await CreateVisit(guaranteeScenario.Request);
        AssertFlags(guaranteed, garant: true, subcontract: true);
        var guaranteedId = guaranteed.GetProperty("experienceId").GetInt32();
        AssertFlags(await UpdateVisit(new { experienceId = guaranteedId, garant = false, isSubcontractWork = false }),
            garant: true, subcontract: false);

        using var combinedResponse = await client.PostAsJsonAsync("/Requests/AddRequestWithExperience", new
        {
            clientId = request.Client.ClientId, date, managerId = scenario.Manager, workersId,
            requestType = RequestType.Guarantee, garant = false, isSubcontractWork = true
        });
        combinedResponse.EnsureSuccessStatusCode();
        var combined = await combinedResponse.Content.ReadFromJsonAsync<JsonElement>();
        AssertFlags(await GetVisit(combined.GetProperty("experienceId").GetInt32()), garant: true, subcontract: true);

        var experienceId = ordinary.GetProperty("experienceId").GetInt32();
        AssertFlags(await UpdateVisit(new { experienceId, garant = true, isSubcontractWork = true }),
            garant: true, subcontract: true);
        AssertFlags(await UpdateVisit(new { experienceId, garant = false, isSubcontractWork = false }),
            garant: false, subcontract: true);
        AssertFlags(await GetVisit(experienceId), garant: false, subcontract: true);
        AssertFlags(await UpdateVisit(new { experienceId, garant = true }), garant: true, subcontract: true);
        AssertFlags(await UpdateVisit(new { experienceId, isSubcontractWork = false }), garant: true, subcontract: false);

        async Task<JsonElement> CreateVisit(int requestId)
        {
            using var response = await client.PostAsJsonAsync("/Experiences/AddExperience",
                new { requestId, date, workersId, garant = false, isSubcontractWork = true });
            response.EnsureSuccessStatusCode();
            return await response.Content.ReadFromJsonAsync<JsonElement>();
        }

        async Task<JsonElement> UpdateVisit(object payload)
        {
            using var response = await client.PutAsJsonAsync("/Experiences/UpdateExperience", payload);
            response.EnsureSuccessStatusCode();
            return await response.Content.ReadFromJsonAsync<JsonElement>();
        }

        Task<JsonElement> GetVisit(int id) => client.GetFromJsonAsync<JsonElement>($"/Experiences/GetExperience?id={id}");
    }

    [Fact]
    public async Task Filtering_either_subcontract_value_requires_warranty()
    {
        var date = new DateTime(2035, 5, 10);
        var subcontract = await fixture.Scenario(date);
        var inHouse = await fixture.Scenario(date);
        var hidden = await fixture.Scenario(date);
        var ordinary = await fixture.Scenario(date);
        await using var db = fixture.OpenDb();
        var subcontractVisit = await db.Experiences.SingleAsync(e => e.ExperienceId == subcontract.Experience);
        subcontractVisit.Garant = true;
        subcontractVisit.IsSubcontractWork = true;
        var inHouseVisit = await db.Experiences.SingleAsync(e => e.ExperienceId == inHouse.Experience);
        inHouseVisit.Garant = true;
        var hiddenVisit = await db.Experiences.SingleAsync(e => e.ExperienceId == hidden.Experience);
        hiddenVisit.IsSubcontractWork = true;
        await db.SaveChangesAsync();

        using var client = fixture.Client();
        await AssertMatches(null, null, [subcontract.Experience, inHouse.Experience, hidden.Experience, ordinary.Experience]);
        await AssertMatches(null, false, [hidden.Experience, ordinary.Experience]);
        await AssertMatches(true, null, [subcontract.Experience]);
        await AssertMatches(false, null, [inHouse.Experience]);
        await AssertMatches(true, false, [subcontract.Experience]);
        await AssertMatches(false, false, [inHouse.Experience]);

        async Task AssertMatches(bool? isSubcontractWork, bool? garant, int[] expected)
        {
            using var response = await client.PostAsJsonAsync("/Experiences/GetList", new
            {
                page = 1,
                pageEntityCount = 25,
                experienceFilter = new { fromDate = date, toDate = date, isSubcontractWork, garant }
            });
            response.EnsureSuccessStatusCode();
            var data = await response.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal(expected.Length, data.GetProperty("item2").GetInt32());
            Assert.Equal(expected.Order(), data.GetProperty("item1").EnumerateArray()
                .Select(row => row.GetProperty("experienceId").GetInt32()).Order());
        }
    }

    private static void AssertFlags(JsonElement visit, bool garant, bool subcontract)
    {
        Assert.Equal(garant, visit.GetProperty("garant").GetBoolean());
        Assert.Equal(subcontract, visit.GetProperty("isSubcontractWork").GetBoolean());
    }
}
