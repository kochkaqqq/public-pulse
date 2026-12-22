using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Application.Experiences.WorkAssessments;
using Domain;
using Domain.enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Pulse.DataBase.Migrations;
using Xunit;

namespace PulseApi.Accounts.Tests;

public sealed class ExperienceWorkAssessmentTests(AccountFixture fixture) : IClassFixture<AccountFixture>
{
    [Fact]
    public async Task Migration_removes_only_the_numeric_values_from_an_existing_review()
    {
        var visit = await fixture.Scenario();
        await using var db = fixture.OpenDb();
        var createdAt = DateTime.UtcNow.Date;
        var review = new ReportReview
        {
            ReportId = visit.Report,
            Status = ReportReviewStatus.Revision,
            Comment = "Уточните выполненные работы",
            CreatedAt = createdAt,
        };
        db.ReportReviews.Add(review);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();

        await using var tx = await db.Database.BeginTransactionAsync();
        var migration = new AddExperienceWorkAssessment();
        var generator = db.GetService<IMigrationsSqlGenerator>();
        foreach (var command in generator.Generate(migration.DownOperations, db.Model))
            await db.Database.ExecuteSqlRawAsync(command.CommandText);
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            UPDATE public."ReportReviews"
            SET "DisciplineRating" = 5, "ProductivityRating" = 4, "DifficultyRating" = 3
            WHERE "ReportReviewId" = {review.ReportReviewId}
            """);
        foreach (var command in generator.Generate(migration.UpOperations, db.Model))
            await db.Database.ExecuteSqlRawAsync(command.CommandText);

        var persisted = await db.ReportReviews.SingleAsync(x => x.ReportReviewId == review.ReportReviewId);
        Assert.Equal((review.ReportId, review.Status, review.Comment, createdAt),
            (persisted.ReportId, persisted.Status, persisted.Comment, persisted.CreatedAt.ToUniversalTime()));
        var columnCount = await db.Database.SqlQueryRaw<int>("""
            SELECT count(*)::integer AS "Value" FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'ReportReviews'
            AND column_name IN ('DisciplineRating', 'ProductivityRating', 'DifficultyRating')
            """).SingleAsync();
        Assert.Equal(0, columnCount);
    }

    [Fact]
    public async Task Work_assessment_is_separate_from_the_report_and_validates_reasons_workers_and_roles()
    {
        var visit = await fixture.Scenario(createReport: false);
        var colleague = await fixture.Scenario();
        var endpoint = Endpoint(visit.Experience);
        using var admin = fixture.Client("Admin");
        using var manager = fixture.Client("Manager");
        using var worker = fixture.Client("Worker", visit.Admin);

        Assert.Equal(HttpStatusCode.Forbidden, (await worker.GetAsync(endpoint)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await worker.PutAsJsonAsync(endpoint, new { hasRemarks = false })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await worker.DeleteAsync(endpoint)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await worker.PostAsJsonAsync("/Experiences/GetList",
            new { experienceFilter = new { workAssessment = 1 } })).StatusCode);
        Assert.Null((await admin.GetFromJsonAsync<WorkAssessmentDetails>(endpoint))!.Assessment);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync(endpoint, new { hasRemarks = true })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync(endpoint,
            Input(Reason(WorkAssessmentReasonType.Other, [visit.Worker], "  ")))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync(endpoint,
            Input(Reason(WorkAssessmentReasonType.NotReadyForWork, [colleague.Worker])))).StatusCode);

        (await admin.PutAsJsonAsync("/Experiences/UpdateExperience", new
        {
            experienceId = visit.Experience,
            workersId = new[] { visit.Worker, colleague.Worker }
        })).EnsureSuccessStatusCode();
        var discipline = Reason(WorkAssessmentReasonType.DisciplineViolation, [visit.Worker]);
        var other = Reason(WorkAssessmentReasonType.Other, [colleague.Worker], "  Не привёз инструмент  ");
        (await admin.PutAsJsonAsync(endpoint, Input(discipline, other))).EnsureSuccessStatusCode();

        var assessment = (await manager.GetFromJsonAsync<WorkAssessmentDetails>(endpoint))!.Assessment!;
        Assert.True(assessment.HasRemarks);
        Assert.Equal(new[] { visit.Worker }, assessment.Reasons[0].WorkerIds);
        Assert.Equal(new[] { colleague.Worker }, assessment.Reasons[1].WorkerIds);
        Assert.Equal("Не привёз инструмент", assessment.Reasons[1].OtherText);
        (await manager.PutAsJsonAsync(endpoint, new { hasRemarks = false })).EnsureSuccessStatusCode();
        Assert.Empty((await admin.GetFromJsonAsync<WorkAssessmentDetails>(endpoint))!.Assessment!.Reasons);
        (await manager.DeleteAsync(endpoint)).EnsureSuccessStatusCode();
        (await manager.DeleteAsync(endpoint)).EnsureSuccessStatusCode();
        Assert.Null((await admin.GetFromJsonAsync<WorkAssessmentDetails>(endpoint))!.Assessment);
    }

    [Fact]
    public async Task Assessment_filter_counts_before_paging_and_roster_updates_prune_reasons()
    {
        var date = new DateTime(2035, 3, 4);
        var first = await fixture.Scenario(date);
        var second = await fixture.Scenario(date, createReport: false);
        var third = await fixture.Scenario(date);
        using var admin = fixture.Client();

        (await admin.PutAsJsonAsync("/Experiences/UpdateExperience", new
        {
            experienceId = first.Experience,
            workersId = new[] { first.Worker, second.Worker }
        })).EnsureSuccessStatusCode();
        (await admin.PutAsJsonAsync(Endpoint(first.Experience), Input(
            Reason(WorkAssessmentReasonType.DisciplineViolation, [first.Worker, second.Worker]),
            Reason(WorkAssessmentReasonType.NotReadyForWork, [second.Worker])))).EnsureSuccessStatusCode();
        (await admin.PutAsJsonAsync(Endpoint(second.Experience), Input(
            Reason(WorkAssessmentReasonType.Other, [second.Worker], "Причина")))).EnsureSuccessStatusCode();
        Assert.Equal((2, 1), await Page(admin, date, WorkAssessmentFilter.HasRemarks,
            [WorkAssessmentReasonType.DisciplineViolation, WorkAssessmentReasonType.Other]));
        Assert.Equal((1, 1), await Page(admin, date, WorkAssessmentFilter.Unassessed));

        (await admin.PutAsJsonAsync("/Experiences/UpdateExperience", new
        {
            experienceId = first.Experience,
            workersId = new[] { first.Worker, third.Worker }
        })).EnsureSuccessStatusCode();
        var assessment = (await admin.GetFromJsonAsync<WorkAssessmentDetails>(Endpoint(first.Experience)))!.Assessment!;
        var reason = Assert.Single(assessment.Reasons);
        Assert.Equal(WorkAssessmentReasonType.DisciplineViolation, reason.Type);
        Assert.Equal(new[] { first.Worker }, reason.WorkerIds);

        await using var db = fixture.OpenDb();
        var clientId = await db.Requests.Where(r => r.RequestId == first.Request).Select(r => r.Client.ClientId).SingleAsync();
        (await admin.PutAsJsonAsync("/Experiences/AssignWorkersToClientExperiences", new
        {
            clientId, workerIds = new[] { third.Worker }
        })).EnsureSuccessStatusCode();
        Assert.Null((await admin.GetFromJsonAsync<WorkAssessmentDetails>(Endpoint(first.Experience)))!.Assessment);

        (await admin.PutAsJsonAsync(Endpoint(first.Experience), new { hasRemarks = false })).EnsureSuccessStatusCode();
        (await admin.PutAsJsonAsync("/Experiences/UpdateExperience", new
        {
            experienceId = first.Experience,
            workersId = new[] { first.Worker, third.Worker }
        })).EnsureSuccessStatusCode();
        Assert.Equal((1, 1), await Page(admin, date, WorkAssessmentFilter.NoRemarks));

        (await admin.PutAsJsonAsync("/Experiences/UpdateExperience", new
        {
            experienceId = first.Experience,
            workersId = Array.Empty<int>()
        })).EnsureSuccessStatusCode();
        Assert.Null((await admin.GetFromJsonAsync<WorkAssessmentDetails>(Endpoint(first.Experience)))!.Assessment);
        Assert.Equal(HttpStatusCode.BadRequest,
            (await admin.PutAsJsonAsync(Endpoint(first.Experience), new { hasRemarks = false })).StatusCode);
    }

    private static string Endpoint(int id) => $"/Experiences/{id}/work-assessment";
    private static WorkAssessmentInput Input(params WorkAssessmentReason[] reasons) => new(true, reasons);
    private static WorkAssessmentReason Reason(WorkAssessmentReasonType type, int[] workers, string? text = null) =>
        new(type, workers, text);

    private static async Task<(int Total, int PageSize)> Page(
        HttpClient client, DateTime date, WorkAssessmentFilter filter, WorkAssessmentReasonType[]? reasons = null)
    {
        using var response = await client.PostAsJsonAsync("/Experiences/GetList", new
        {
            page = 1,
            pageEntityCount = 1,
            experienceFilter = new { fromDate = date, toDate = date, workAssessment = filter, workAssessmentReasons = reasons },
        });
        response.EnsureSuccessStatusCode();
        var data = await response.Content.ReadFromJsonAsync<JsonElement>();
        return (data.GetProperty("item2").GetInt32(), data.GetProperty("item1").GetArrayLength());
    }
}
