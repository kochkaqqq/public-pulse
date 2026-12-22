using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Application.CommonQueries.GetDashboardStats;
using Domain;
using Domain.enums;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace PulseApi.Accounts.Tests;

public sealed class WorkerDashboardTests(AccountFixture fixture) : IClassFixture<AccountFixture>
{
    [Fact]
    public async Task Dashboard_uses_inclusive_visit_dates_and_counts_only_personal_remarks_as_failures()
    {
        var from = new DateTime(2035, 2, 1);
        var to = new DateTime(2035, 3, 31);
        var selected = await fixture.Scenario(from);
        var teammate = await fixture.Scenario(to, createReport: false);
        var unassessed = await fixture.Scenario(from.AddDays(1));
        var excluded = await fixture.Scenario(to.AddDays(1));

        await using (var db = fixture.OpenDb())
        {
            var worker = await db.Workers.SingleAsync(worker => worker.WorkerId == selected.Worker);
            var firstVisit = await db.Experiences.SingleAsync(visit => visit.ExperienceId == selected.Experience);
            firstVisit.WorkAssessment = new ExperienceWorkAssessment
            {
                HasRemarks = true,
                Reasons = [new() { Type = WorkAssessmentReasonType.DisciplineViolation, WorkerIds = [worker.WorkerId] }]
            };
            var teammateVisit = await db.Experiences.Include(visit => visit.Workers)
                .SingleAsync(visit => visit.ExperienceId == teammate.Experience);
            teammateVisit.Workers.Add(worker);
            teammateVisit.DifficultyType = ExperienceDifficultyType.Complex;
            teammateVisit.WorkAssessment = new ExperienceWorkAssessment
            {
                HasRemarks = true,
                Reasons = [new() { Type = WorkAssessmentReasonType.NotReadyForWork, WorkerIds = [teammate.Worker] }]
            };
            foreach (var id in new[] { unassessed.Experience, excluded.Experience })
            {
                var visit = await db.Experiences.Include(visit => visit.Workers).SingleAsync(visit => visit.ExperienceId == id);
                visit.Workers.Add(worker);
            }
            var archivedReport = await db.Reports.SingleAsync(report => report.ReportId == unassessed.Report);
            archivedReport.IsArchive = true;
            var legacyVisit = await db.Experiences.SingleAsync(visit => visit.ExperienceId == unassessed.Experience);
            legacyVisit.DifficultyType = (ExperienceDifficultyType)99;

            db.WorkerReportInfos.AddRange(
                new WorkerReportInfo { ExperienceId = selected.Experience, WorkerId = worker.WorkerId, TimeStart = from.AddHours(8), TimeEnd = from.AddHours(9.5) },
                new WorkerReportInfo { ExperienceId = teammate.Experience, WorkerId = worker.WorkerId, TimeStart = to.AddHours(8) },
                new WorkerReportInfo { ExperienceId = teammate.Experience, WorkerId = teammate.Worker, TimeStart = to.AddHours(8), TimeEnd = to.AddHours(12) });
            await db.SaveChangesAsync();
        }

        var endpoint = $"/Stats/Dashboard/Worker?workerId={selected.Worker}&from=2035-02-01&to=2035-03-31";
        using var manager = fixture.Client("Manager");
        var stats = (await manager.GetFromJsonAsync<WorkerDashboardStats>(endpoint))!;
        Assert.Equal((3, 90d, 1), (stats.TotalVisits, stats.WorkedMinutes, stats.FailedVisits));
        Assert.Equal((0, 2, 1, 1), (stats.CleanVisits, stats.VisitsWithRemarks, stats.UnassessedVisits, stats.VisitsWithReports));
        Assert.Equal(1, stats.DifficultyCounts[(int)ExperienceDifficultyType.NoSurcharge]);
        Assert.Equal(1, stats.DifficultyCounts[(int)ExperienceDifficultyType.Complex]);
        Assert.Equal(1, stats.DifficultyCounts[99]);
        Assert.All(stats.Bonus.Rows, row => Assert.Equal(0, row.VisitCount));
        Assert.Equal(0L, stats.Bonus.AmountRubles);

        await AssertVisits([selected.Experience], hasReport: true);
        await AssertVisits([teammate.Experience, unassessed.Experience], hasReport: false);
        await AssertVisits([], assessment: WorkAssessmentFilter.NoRemarks);
        await AssertVisits([selected.Experience, teammate.Experience], assessment: WorkAssessmentFilter.HasRemarks);
        await AssertVisits([unassessed.Experience], assessment: WorkAssessmentFilter.Unassessed);
        await AssertVisits([selected.Experience], difficulties: [ExperienceDifficultyType.NoSurcharge]);
        await AssertVisits([unassessed.Experience], includeUnspecified: true);
        await AssertVisits([teammate.Experience, unassessed.Experience],
            difficulties: [ExperienceDifficultyType.Complex], includeUnspecified: true);

        using var workerClient = fixture.Client("Worker", selected.Admin);
        Assert.Equal(HttpStatusCode.Forbidden, (await workerClient.GetAsync(endpoint)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await manager.GetAsync(endpoint.Replace("2035-03-31", "2035-01-31"))).StatusCode);

        async Task AssertVisits(int[] expected, bool? hasReport = null, WorkAssessmentFilter? assessment = null,
            ExperienceDifficultyType[]? difficulties = null, bool includeUnspecified = false)
        {
            using var response = await manager.PostAsJsonAsync("/Experiences/GetList", new
            {
                page = 1,
                pageEntityCount = 25,
                experienceFilter = new
                {
                    fromDate = from,
                    toDate = to,
                    workers = new[] { new { id = selected.Worker, name = "Сотрудник" } },
                    hasReport,
                    workAssessment = assessment,
                    difficultyTypes = difficulties,
                    includeUnspecifiedDifficulty = includeUnspecified
                }
            });
            response.EnsureSuccessStatusCode();
            var result = await response.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal(expected.Length, result.GetProperty("item2").GetInt32());
            Assert.Equal(expected.Order(), result.GetProperty("item1").EnumerateArray()
                .Select(visit => visit.GetProperty("experienceId").GetInt32()).Order());
        }
    }

    [Fact]
    public async Task Bonus_weights_only_assessed_visits_without_remarks_for_the_selected_worker_and_period()
    {
        var from = new DateTime(2035, 6, 1);
        var to = new DateTime(2035, 6, 30);
        var selected = await fixture.Scenario(from, createReport: false);
        var other = await fixture.Scenario(from, createReport: false);

        await using (var db = fixture.OpenDb())
        {
            var firstVisit = await db.Experiences.Include(visit => visit.Request).Include(visit => visit.Workers)
                .SingleAsync(visit => visit.ExperienceId == selected.Experience);
            var worker = Assert.Single(firstVisit.Workers);
            var otherVisit = await db.Experiences.SingleAsync(visit => visit.ExperienceId == other.Experience);
            firstVisit.DifficultyType = ExperienceDifficultyType.Simple;
            firstVisit.WorkAssessment = new ExperienceWorkAssessment();
            otherVisit.DifficultyType = ExperienceDifficultyType.Commissioning;
            otherVisit.WorkAssessment = new ExperienceWorkAssessment();

            db.Experiences.AddRange(
                Visit(to, ExperienceDifficultyType.Simple),
                Visit(from, ExperienceDifficultyType.Medium),
                Visit(from, ExperienceDifficultyType.Complex),
                Visit(from, ExperienceDifficultyType.Commissioning),
                Visit(from, ExperienceDifficultyType.NoSurcharge),
                Visit(from, (ExperienceDifficultyType)99),
                Visit(from, ExperienceDifficultyType.Commissioning, isArchive: true),
                Visit(from.AddDays(-1), ExperienceDifficultyType.Commissioning),
                Visit(to.AddDays(1), ExperienceDifficultyType.Commissioning));

            var unassessedVisit = Visit(from, ExperienceDifficultyType.Commissioning);
            unassessedVisit.WorkAssessment = null;
            db.Experiences.Add(unassessedVisit);
            await db.SaveChangesAsync();

            Experience Visit(DateTime date, ExperienceDifficultyType difficulty, bool isArchive = false) => new()
            {
                Date = date,
                Request = firstVisit.Request,
                Workers = [worker],
                DifficultyType = difficulty,
                WorkAssessment = new ExperienceWorkAssessment(),
                IsArchive = isArchive
            };
        }

        using var manager = fixture.Client("Manager");
        var endpoint = $"/Stats/Dashboard/Worker?workerId={selected.Worker}&from=2035-06-01&to=2035-06-30";
        var stats = (await manager.GetFromJsonAsync<WorkerDashboardStats>(endpoint))!;

        Assert.Equal(0, stats.VisitsWithReports);
        Assert.Equal(7, stats.CleanVisits);
        Assert.Equal(new WorkerDashboardBonusRow[]
        {
            new(ExperienceDifficultyType.NoSurcharge, 1, 0, 0),
            new(ExperienceDifficultyType.Simple, 2, 1, 2),
            new(ExperienceDifficultyType.Medium, 1, 2, 2),
            new(ExperienceDifficultyType.Complex, 1, 3, 3),
            new(ExperienceDifficultyType.Commissioning, 1, 5, 5)
        }, stats.Bonus.Rows);
        Assert.Equal(12, stats.Bonus.TotalPoints);
        Assert.Equal(300, stats.Bonus.RublesPerPoint);
        Assert.Equal(3600L, stats.Bonus.AmountRubles);
    }
}
