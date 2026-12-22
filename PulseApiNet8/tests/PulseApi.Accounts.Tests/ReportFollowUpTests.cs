using System.Net.Http.Json;
using System.Text.Json;
using Domain;
using Domain.enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Pulse.DataBase.Migrations;
using Xunit;

namespace PulseApi.Accounts.Tests;

public class ReportFollowUpTests(AccountFixture fixture) : IClassFixture<AccountFixture>
{
    private static readonly DateTime Friday = new(2026, 11, 13);
    private static readonly DateTime Monday = Friday.AddDays(3);
    private const string RemainingWork = "Replace the filter";

    [Theory]
    [InlineData("Manager", false, ReportState.None, null, ReportState.NotChecked)]
    [InlineData("Worker", false, ReportState.None, false, ReportState.NotChecked)]
    [InlineData("Manager", false, ReportState.None, true, ReportState.None)]
    [InlineData("Manager", false, ReportState.Approved, false, ReportState.Approved)]
    [InlineData("Manager", false, ReportState.Rejected, false, ReportState.Rejected)]
    [InlineData("Manager", true, ReportState.Approved, false, ReportState.Approved)]
    public async Task Creating_a_report_marks_an_unreported_visit_for_review_when_requested(
        string role, bool existingReport, ReportState initialState, bool? skipStatusUpdate, ReportState expectedState)
    {
        var scenario = await fixture.Scenario(Friday, createReport: existingReport);
        await using var db = fixture.OpenDb();
        var visit = await db.Experiences.SingleAsync(e => e.ExperienceId == scenario.Experience);
        visit.ReportState = initialState;
        await db.SaveChangesAsync();

        using var client = fixture.Client(role, role == "Worker" ? scenario.Admin : null);
        using var response = await client.PutAsJsonAsync("/Reports/UpdateReport", new
        {
            id = scenario.Report,
            experienceId = scenario.Experience,
            updateOn = Friday,
            isNotUpdateExperienceReportStatus = skipStatusUpdate
        });
        response.EnsureSuccessStatusCode();

        var experience = await client.GetFromJsonAsync<JsonElement>($"/Experiences/GetExperience?id={scenario.Experience}");
        Assert.Equal((int)expectedState, experience.GetProperty("reportState").GetInt32());
        Assert.Equal(1, await db.Reports.CountAsync(r => r.ExperienceId == scenario.Experience));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Filling_todays_report_creates_a_separate_follow_up_on_monday(bool firstSave)
    {
        fixture.Clock.UtcNow = new DateTimeOffset(2026, 11, 12, 19, 0, 0, TimeSpan.Zero);
        var scenario = await fixture.Scenario(Friday, createReport: !firstSave);
        using var client = fixture.Client();
        await using var db = fixture.OpenDb();
        var source = await db.Experiences.Include(e => e.Request).Include(e => e.Workers)
            .SingleAsync(e => e.ExperienceId == scenario.Experience);
        source.Garant = true;
        source.IsSubcontractWork = true;
        source.DifficultyType = ExperienceDifficultyType.Commissioning;
        db.Experiences.Add(new Experience { Request = source.Request, Date = Monday, WorkPlan = "Already scheduled" });
        await db.SaveChangesAsync();

        var response = await SaveReport(client, scenario.Experience, scenario.Report, RemainingWork, isWorkDone: true);
        Assert.False(response.TryGetProperty("followUpExperienceCreated", out _));
        Assert.True(await db.Reports.Where(r => r.ExperienceId == scenario.Experience)
            .Select(r => r.FollowUpExperienceCreated).SingleAsync());

        var followUp = await db.Experiences.Include(e => e.Workers)
            .SingleAsync(e => e.Request.RequestId == scenario.Request && e.WorkPlan == RemainingWork);
        Assert.Equal(Monday, followUp.Date);
        Assert.Equal(scenario.Worker, Assert.Single(followUp.Workers).WorkerId);
        Assert.True(followUp.Garant);
        Assert.True(followUp.IsSubcontractWork);
        Assert.Equal(ExperienceDifficultyType.Commissioning, followUp.DifficultyType);
        Assert.Equal(2, await db.Experiences.CountAsync(e => e.Request.RequestId == scenario.Request && e.Date == Monday));
    }

    [Fact]
    public async Task Editing_a_report_that_already_had_remaining_work_does_not_create_a_follow_up()
    {
        SetFridayClock();
        var scenario = await fixture.Scenario(Friday);
        await using var db = fixture.OpenDb();
        var report = await db.Reports.SingleAsync(r => r.ReportId == scenario.Report);
        report.RemainWork = "Existing plan";
        await db.SaveChangesAsync();

        using var client = fixture.Client();
        await SaveReport(client, scenario.Experience, scenario.Report, RemainingWork);

        Assert.Equal(1, await db.Experiences.CountAsync(e => e.Request.RequestId == scenario.Request));
        await db.Entry(report).ReloadAsync();
        Assert.Equal(RemainingWork, report.RemainWork);
        Assert.False(report.FollowUpExperienceCreated);
    }

    [Theory]
    [InlineData(true, -1)]
    [InlineData(false, -1)]
    [InlineData(true, 1440)]
    [InlineData(false, 1440)]
    public async Task Reports_for_other_days_save_without_creating_a_follow_up(bool firstSave, int minutesFromFridayMidnight)
    {
        fixture.Clock.UtcNow = new DateTimeOffset(2026, 11, 12, 19, 0, 0, TimeSpan.Zero)
            .AddMinutes(minutesFromFridayMidnight);
        var scenario = await fixture.Scenario(Friday, createReport: !firstSave);
        using var client = fixture.Client();
        await SaveReport(client, scenario.Experience, scenario.Report, RemainingWork);

        await using var db = fixture.OpenDb();
        Assert.Equal(1, await db.Experiences.CountAsync(e => e.Request.RequestId == scenario.Request));
        var report = await db.Reports.SingleAsync(r => r.ExperienceId == scenario.Experience);
        Assert.Equal(RemainingWork, report.RemainWork);
        Assert.False(report.FollowUpExperienceCreated);
    }

    [Fact]
    public async Task Repeated_and_parallel_saves_create_only_one_follow_up()
    {
        SetFridayClock();
        var scenario = await fixture.Scenario(Friday);
        using var client = fixture.Client();
        await SaveReport(client, scenario.Experience, scenario.Report, "   ", isWorkDone: false);
        await SaveReport(client, scenario.Experience, scenario.Report, null, isWorkDone: true);

        await using var db = fixture.OpenDb();
        Assert.Equal(1, await db.Experiences.CountAsync(e => e.Request.RequestId == scenario.Request));

        await Task.WhenAll(Enumerable.Range(0, 5)
            .Select(_ => SaveReport(client, scenario.Experience, scenario.Report, RemainingWork)));
        await SaveReport(client, scenario.Experience, scenario.Report, "Edited text");
        await SaveReport(client, scenario.Experience, scenario.Report, "");
        await SaveReport(client, scenario.Experience, scenario.Report, "Filled again");

        Assert.Equal(2, await db.Experiences.CountAsync(e => e.Request.RequestId == scenario.Request));
        var followUp = await db.Experiences.SingleAsync(e => e.Request.RequestId == scenario.Request && e.Date == Monday);
        Assert.Equal(RemainingWork, followUp.WorkPlan);
        var report = await db.Reports.SingleAsync(r => r.ReportId == scenario.Report);
        Assert.True(report.FollowUpExperienceCreated);
        Assert.Equal("Filled again", report.RemainWork);
    }

    [Fact]
    public async Task Editing_the_experience_saves_remaining_work_without_creating_a_follow_up()
    {
        SetFridayClock();
        var scenario = await fixture.Scenario(Friday);
        using var client = fixture.Client();
        using var response = await client.PutAsJsonAsync("/Experiences/UpdateExperience",
            new { experienceId = scenario.Experience, remainWork = RemainingWork });
        response.EnsureSuccessStatusCode();

        await using var db = fixture.OpenDb();
        var experience = await db.Experiences.SingleAsync(e => e.Request.RequestId == scenario.Request);
        Assert.Equal(RemainingWork, experience.RemainWork);
    }

    [Fact]
    public async Task Migration_sets_the_marker_to_false_for_existing_reports()
    {
        var scenario = await fixture.Scenario();
        await using var db = fixture.OpenDb();
        await using var transaction = await db.Database.BeginTransactionAsync();
        var migration = new AddReportFollowUpExperienceCreated();
        var sqlGenerator = db.GetService<IMigrationsSqlGenerator>();
        foreach (var command in sqlGenerator.Generate(migration.DownOperations.Concat(migration.UpOperations).ToArray(), db.Model))
            await db.Database.ExecuteSqlRawAsync(command.CommandText);

        Assert.False(await db.Reports.Where(r => r.ReportId == scenario.Report)
            .Select(r => r.FollowUpExperienceCreated).SingleAsync());
        Assert.Equal(1, await db.Experiences.CountAsync(e => e.Request.RequestId == scenario.Request));
    }

    private void SetFridayClock() =>
        fixture.Clock.UtcNow = new DateTimeOffset(2026, 11, 12, 19, 15, 0, TimeSpan.Zero);

    private static async Task<JsonElement> SaveReport(
        HttpClient client, int experienceId, int reportId, string? remainWork, bool? isWorkDone = null)
    {
        using var response = await client.PutAsJsonAsync("/Reports/UpdateReport",
            new { id = reportId, experienceId, remainWork, isWorkDone, updateOn = Friday });
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<JsonElement>();
    }
}
