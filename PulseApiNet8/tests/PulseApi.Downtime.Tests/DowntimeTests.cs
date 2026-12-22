using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Application.WorkerDowntimes.DTO;
using Domain;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace PulseApi.Downtime.Tests;

public class DowntimeTests(DowntimeFixture fixture) : IClassFixture<DowntimeFixture>
{
    // PostgreSQL timestamps have microsecond precision.
    private static string Local(DateTime date) => date.ToString("yyyy-MM-dd'T'HH:mm:ss.ffffff");
    private object StartBody(int exp, int? worker = null, DateTime? start = null) => new
    {
        ExperienceId = exp, WorkerId = worker ?? fixture.OwnWorkerId,
        TimeStart = Local(start ?? DateTime.Now.AddHours(-2)), Reason = "Ожидание", Comment = "test"
    };
    private async Task<WorkerDowntimeDTO> Start(HttpClient client, int exp)
    {
        var response = await client.PostAsJsonAsync("/WorkerDowntimes/Start", StartBody(exp));
        Assert.True(response.IsSuccessStatusCode, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<WorkerDowntimeDTO>())!;
    }

    [Theory]
    [InlineData("/WorkerDowntimes/Start", true)]
    [InlineData("/WorkerDowntimes/End", true)]
    [InlineData("/WorkerDowntimes/GetActive?experienceId=1&workerId=1", false)]
    [InlineData("/WorkerDowntimes/GetList?experienceId=1", false)]
    [InlineData("/Reports/AddWorkerReportInfo", true)]
    [InlineData("/Reports/FillWorkerReportInfo", true)]
    public async Task Anonymous_IsRejected(string url, bool post)
    {
        using var client = fixture.Client(null);
        var response = post ? await client.PostAsJsonAsync(url, new { }) : await client.GetAsync(url);
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Theory]
    [InlineData("/WorkerDowntimes/Start")]
    [InlineData("/WorkerDowntimes/End")]
    [InlineData("/Reports/AddWorkerReportInfo")]
    [InlineData("/Reports/FillWorkerReportInfo")]
    public async Task Worker_CannotMutateOtherWorker(string url)
    {
        var exp = await fixture.NewExperience();
        using var client = fixture.Client();
        var response = await client.PostAsJsonAsync(url, StartBody(exp, fixture.OtherWorkerId));
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Worker_ListIsOwnOnly_AndUnassignedExperienceIsForbidden()
    {
        var exp = await fixture.NewExperience();
        using var own = fixture.Client();
        using var other = fixture.Client("Worker", fixture.OtherAdminId);
        await Start(own, exp);
        (await other.PostAsJsonAsync("/WorkerDowntimes/Start", StartBody(exp, fixture.OtherWorkerId))).EnsureSuccessStatusCode();
        var list = await own.GetFromJsonAsync<WorkerDowntimeDTO[]>($"/WorkerDowntimes/GetList?experienceId={exp}");
        Assert.Single(list!);
        Assert.Equal(fixture.OwnWorkerId, list![0].WorkerId);
        foreach (var path in new[] { "GetList", "GetActive" })
            Assert.Equal(HttpStatusCode.Forbidden, (await own.GetAsync(
                $"/WorkerDowntimes/{path}?experienceId={exp}&workerId={fixture.OtherWorkerId}")).StatusCode);
        var unassigned = await fixture.NewExperience(ownAssigned: false);
        Assert.Equal(HttpStatusCode.Forbidden, (await own.PostAsJsonAsync("/WorkerDowntimes/Start", StartBody(unassigned))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await own.GetAsync($"/WorkerDowntimes/GetList?experienceId={unassigned}")).StatusCode);
    }

    [Theory]
    [InlineData("Admin")]
    [InlineData("SuperAdmin")]
    [InlineData("Manager")]
    public async Task Management_CanReadAndChangeOtherWorkers(string role)
    {
        var exp = await fixture.NewExperience();
        using var client = fixture.Client(role);
        var start = await client.PostAsJsonAsync("/WorkerDowntimes/Start", StartBody(exp, fixture.OtherWorkerId));
        start.EnsureSuccessStatusCode();
        var dt = (await start.Content.ReadFromJsonAsync<WorkerDowntimeDTO>())!;
        (await client.GetAsync($"/WorkerDowntimes/GetActive?experienceId={exp}&workerId={fixture.OtherWorkerId}")).EnsureSuccessStatusCode();
        (await client.PostAsJsonAsync("/WorkerDowntimes/End", new
        {
            ExperienceId = exp, WorkerId = fixture.OtherWorkerId, DowntimeId = dt.Id, TimeEnd = Local(DateTime.Now.AddHours(-1))
        })).EnsureSuccessStatusCode();
        (await client.PostAsJsonAsync("/Reports/FillWorkerReportInfo", new
        {
            ExperienceId = exp, WorkerId = fixture.OtherWorkerId, TimeEnd = Local(DateTime.Now.AddMinutes(-30))
        })).EnsureSuccessStatusCode();
        (await client.PostAsJsonAsync("/Reports/AddWorkerReportInfo", StartBody(exp, fixture.OtherWorkerId, DateTime.Now.AddHours(-3)))).EnsureSuccessStatusCode();
        Assert.Single((await client.GetFromJsonAsync<WorkerDowntimeDTO[]>($"/WorkerDowntimes/GetList?experienceId={exp}"))!);
    }

    [Theory]
    [InlineData("Admin")]
    [InlineData("SuperAdmin")]
    [InlineData("Manager")]
    [InlineData("CustomManagerRole")]
    public async Task Management_CanFillAndCorrectShift_BeforeReportExists(string role)
    {
        var exp = await fixture.NewExperience(started: false);
        using var client = fixture.Client(role, fixture.ManagerAdminId);
        var start = new DateTime(2026, 10, 20, 9, 0, 0);
        // The report editor uses zero for a report which has not been saved yet.
        var response = await client.PostAsJsonAsync("/Reports/FillWorkerReportInfo", new
        {
            ExperienceId = exp, ReportId = 0, WorkerId = fixture.OtherWorkerId,
            TimeStart = Local(start), TimeEnd = Local(start.AddHours(8))
        });
        Assert.True(response.IsSuccessStatusCode, await response.Content.ReadAsStringAsync());
        // A partial start correction must preserve the recorded end.
        (await client.PostAsJsonAsync("/Reports/FillWorkerReportInfo", new
        {
            ExperienceId = exp, WorkerId = fixture.OtherWorkerId, TimeStart = Local(start.AddHours(1))
        })).EnsureSuccessStatusCode();
        await using (var db = fixture.OpenDb())
        {
            var shift = await db.WorkerReportInfos.SingleAsync(s => s.ExperienceId == exp && s.WorkerId == fixture.OtherWorkerId);
            Assert.Equal(start.AddHours(1), shift.TimeStart);
            Assert.Equal(start.AddHours(8), shift.TimeEnd);
        }
        // Explicit null, unlike an omitted end, clears the value from the editor.
        (await client.PostAsJsonAsync("/Reports/FillWorkerReportInfo", new
        {
            ExperienceId = exp, WorkerId = fixture.OtherWorkerId, TimeEnd = (string?)null
        })).EnsureSuccessStatusCode();
        await using var saved = fixture.OpenDb();
        Assert.Null((await saved.WorkerReportInfos.SingleAsync(s => s.ExperienceId == exp && s.WorkerId == fixture.OtherWorkerId)).TimeEnd);
        Assert.False(await saved.Reports.AnyAsync(r => r.ExperienceId == exp));
    }

    [Fact]
    public async Task ParallelStarts_CreateOneInterval_AndRetriesDoNotChangeIt()
    {
        var exp = await fixture.NewExperience();
        using var client = fixture.Client();
        var responses = await Task.WhenAll(Enumerable.Range(0, 12).Select(_ => client.PostAsJsonAsync("/WorkerDowntimes/Start", StartBody(exp))));
        var ids = new List<int>();
        foreach (var response in responses)
        {
            Assert.True(response.IsSuccessStatusCode, await response.Content.ReadAsStringAsync());
            ids.Add((await response.Content.ReadFromJsonAsync<WorkerDowntimeDTO>())!.Id);
        }
        Assert.Single(ids.Distinct());
        var retry = await client.PostAsJsonAsync("/WorkerDowntimes/Start", new { ExperienceId = exp, WorkerId = fixture.OwnWorkerId, Reason = "changed" });
        Assert.Equal("Ожидание", (await retry.Content.ReadFromJsonAsync<WorkerDowntimeDTO>())!.Reason);
        await using var db = fixture.OpenDb();
        Assert.Equal(1, await db.WorkerDowntimes.CountAsync(d => d.ExperienceId == exp && d.WorkerId == fixture.OwnWorkerId));
    }

    [Fact]
    public async Task RepeatedEndById_PreservesOriginalEnd_WithoutIdReturns404()
    {
        var exp = await fixture.NewExperience();
        using var client = fixture.Client();
        var dt = await Start(client, exp);
        var end = Local(DateTime.Now.AddHours(-1));
        (await client.PostAsJsonAsync("/WorkerDowntimes/End", new { ExperienceId = exp, WorkerId = fixture.OwnWorkerId, DowntimeId = dt.Id, TimeEnd = end })).EnsureSuccessStatusCode();
        var responses = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => client.PostAsJsonAsync("/WorkerDowntimes/End",
            new { ExperienceId = exp, WorkerId = fixture.OwnWorkerId, DowntimeId = dt.Id, TimeEnd = Local(DateTime.Now) })));
        foreach (var response in responses)
        {
            response.EnsureSuccessStatusCode();
            Assert.Equal(DateTime.Parse(end), (await response.Content.ReadFromJsonAsync<WorkerDowntimeDTO>())!.TimeEnd);
        }
        Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsJsonAsync("/WorkerDowntimes/End", new { ExperienceId = exp, WorkerId = fixture.OwnWorkerId })).StatusCode);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task StartRacingShiftChange_IsConsistent(bool close)
    {
        using var client = fixture.Client();
        for (var i = 0; i < 8; i++)
        {
            var exp = await fixture.NewExperience();
            var start = DateTime.Now.AddHours(-1);
            var shiftChange = close
                ? new { ExperienceId = exp, WorkerId = fixture.OwnWorkerId, TimeStart = (string?)null, TimeEnd = (string?)Local(start.AddMinutes(10)) }
                : new { ExperienceId = exp, WorkerId = fixture.OwnWorkerId, TimeStart = (string?)Local(start.AddMinutes(10)), TimeEnd = (string?)null };
            var responses = await Task.WhenAll(client.PostAsJsonAsync("/WorkerDowntimes/Start", StartBody(exp, start: start)),
                client.PostAsJsonAsync("/Reports/FillWorkerReportInfo", shiftChange));
            Assert.True(responses[0].IsSuccessStatusCode || responses[0].StatusCode == HttpStatusCode.BadRequest, await responses[0].Content.ReadAsStringAsync());
            responses[1].EnsureSuccessStatusCode();
            await using var db = fixture.OpenDb();
            var shift = await db.WorkerReportInfos.SingleAsync(s => s.ExperienceId == exp && s.WorkerId == fixture.OwnWorkerId);
            var list = await db.WorkerDowntimes.Where(d => d.ExperienceId == exp).ToListAsync();
            Assert.True(list.Count <= 1);
            Assert.All(list, d =>
            {
                Assert.True(d.TimeStart >= shift.TimeStart);
                if (close) Assert.True(d.TimeEnd.HasValue && d.TimeEnd <= shift.TimeEnd);
            });
        }
    }

    [Theory]
    [InlineData("/Reports/FillWorkerReportInfo")]
    [InlineData("/Reports/AddWorkerReportInfo")]
    public async Task ShiftCorrection_ClipsHistoryAndPreservesZeroIntervals(string url)
    {
        var exp = await fixture.NewExperience();
        var start = DateTime.Parse(Local(DateTime.Now.AddHours(-2)));
        await using (var db = fixture.OpenDb())
        {
            db.WorkerDowntimes.AddRange(
                new WorkerDowntime { ExperienceId = exp, WorkerId = fixture.OwnWorkerId, TimeStart = start.AddHours(-1), TimeEnd = start.AddMinutes(-30), Reason = "old", Comment = "preserve" },
                new WorkerDowntime { ExperienceId = exp, WorkerId = fixture.OwnWorkerId, TimeStart = start.AddMinutes(-15), TimeEnd = start.AddMinutes(15), Reason = "overlap" },
                new WorkerDowntime { ExperienceId = exp, WorkerId = fixture.OwnWorkerId, TimeStart = start.AddMinutes(30), Reason = "active" });
            await db.SaveChangesAsync();
        }
        using var client = fixture.Client();
        (await client.PostAsJsonAsync(url, StartBody(exp, start: start))).EnsureSuccessStatusCode();
        (await client.PostAsJsonAsync("/Reports/FillWorkerReportInfo", new { ExperienceId = exp, WorkerId = fixture.OwnWorkerId, TimeEnd = Local(start.AddMinutes(20)) })).EnsureSuccessStatusCode();
        var list = (await client.GetFromJsonAsync<WorkerDowntimeDTO[]>($"/WorkerDowntimes/GetList?experienceId={exp}"))!;
        Assert.Equal(3, list.Length);
        Assert.Equal(start, list.Single(d => d.Reason == "old").TimeStart);
        Assert.Equal(start, list.Single(d => d.Reason == "old").TimeEnd);
        Assert.Equal("preserve", list.Single(d => d.Reason == "old").Comment);
        Assert.Equal(start, list.Single(d => d.Reason == "overlap").TimeStart);
        Assert.Equal(start.AddMinutes(15), list.Single(d => d.Reason == "overlap").TimeEnd);
        Assert.Equal(start.AddMinutes(20), list.Single(d => d.Reason == "active").TimeStart);
        Assert.Equal(start.AddMinutes(20), list.Single(d => d.Reason == "active").TimeEnd);
    }

    [Fact]
    public async Task InvalidIntervals_Are400_AndDoNotMutateState()
    {
        var exp = await fixture.NewExperience();
        using var client = fixture.Client();
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/WorkerDowntimes/Start", StartBody(exp, start: DateTime.Now.AddHours(-5)))).StatusCode);
        var dt = await Start(client, exp);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/WorkerDowntimes/End", new { ExperienceId = exp, WorkerId = fixture.OwnWorkerId, DowntimeId = dt.Id, TimeEnd = Local(dt.TimeStart.AddMinutes(-1)) })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/Reports/FillWorkerReportInfo", new
        { ExperienceId = exp, WorkerId = fixture.OwnWorkerId, TimeEnd = Local(DateTime.Now.AddHours(-6)) })).StatusCode);
        (await client.PostAsJsonAsync("/WorkerDowntimes/End", new { ExperienceId = exp, WorkerId = fixture.OwnWorkerId, DowntimeId = dt.Id, TimeEnd = Local(DateTime.Now.AddHours(-1)) })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/WorkerDowntimes/Start", StartBody(exp, start: dt.TimeStart.AddMinutes(10)))).StatusCode);
        await using var db = fixture.OpenDb();
        Assert.Null((await db.WorkerReportInfos.SingleAsync(s => s.ExperienceId == exp && s.WorkerId == fixture.OwnWorkerId)).TimeEnd);
    }

    [Theory]
    [InlineData("Z")]
    [InlineData("+05:00")]
    [InlineData("-03:00")]
    public async Task TimezoneSuffix_IsRejectedOnAllTimeInputs(string suffix)
    {
        var exp = await fixture.NewExperience();
        using var client = fixture.Client();
        foreach (var pair in new[]
        {
            ("/WorkerDowntimes/Start", "TimeStart"), ("/WorkerDowntimes/End", "TimeEnd"),
            ("/Reports/AddWorkerReportInfo", "TimeStart"), ("/Reports/FillWorkerReportInfo", "TimeStart"),
            ("/Reports/FillWorkerReportInfo", "TimeEnd")
        })
        {
            var body = JsonSerializer.Serialize(new Dictionary<string, object>
            {
                ["ExperienceId"] = exp, ["WorkerId"] = fixture.OwnWorkerId, [pair.Item2] = Local(DateTime.Now.AddHours(-1)) + suffix
            });
            Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsync(pair.Item1, new StringContent(body, Encoding.UTF8, "application/json"))).StatusCode);
        }
    }

    [Fact]
    public async Task LocalDatesAndLongText_Roundtrip_AndModelHasNoLengthLimits()
    {
        var exp = await fixture.NewExperience();
        using var client = fixture.Client();
        var start = DateTime.Parse(Local(DateTime.Now.AddHours(-1)));
        var response = await client.PostAsJsonAsync("/WorkerDowntimes/Start", new
        {
            ExperienceId = exp, WorkerId = fixture.OwnWorkerId, TimeStart = Local(start), Reason = new string('r', 500), Comment = new string('c', 5000)
        });
        response.EnsureSuccessStatusCode();
        var dt = (await response.Content.ReadFromJsonAsync<WorkerDowntimeDTO>())!;
        Assert.Equal(start, dt.TimeStart);
        Assert.Equal(DateTimeKind.Unspecified, dt.TimeStart.Kind);
        await using var db = fixture.OpenDb();
        var saved = await db.WorkerDowntimes.SingleAsync(d => d.Id == dt.Id);
        Assert.Equal(start, saved.TimeStart);
        Assert.Equal(5000, saved.Comment!.Length);
        Assert.InRange(saved.CreatedAt, DateTime.Now.AddMinutes(-1), DateTime.Now.AddMinutes(1));
        var model = db.Model.FindEntityType(typeof(WorkerDowntime))!;
        Assert.Null(model.FindProperty(nameof(WorkerDowntime.Reason))!.GetMaxLength());
        Assert.False(model.FindProperty(nameof(WorkerDowntime.Reason))!.IsNullable);
        Assert.Null(model.FindProperty(nameof(WorkerDowntime.Comment))!.GetMaxLength());
        foreach (var name in new[] { "TimeStart", "TimeEnd", "CreatedAt" })
            Assert.Equal("timestamp without time zone", model.FindProperty(name)!.GetColumnType());
    }

    [Fact]
    public async Task Notifications_ObserveCommittedData()
    {
        var exp = await fixture.NewExperience();
        using var client = fixture.Client();
        var dt = await Start(client, exp);
        var created = Assert.Single(fixture.Probe.Snapshots, s => s.ExperienceId == exp);
        Assert.Equal(dt.Id, Assert.Single(created.Downtimes).Id);
        (await client.PostAsJsonAsync("/Reports/FillWorkerReportInfo", new
        { ExperienceId = exp, WorkerId = fixture.OwnWorkerId, TimeEnd = Local(DateTime.Now.AddMinutes(-30)) })).EnsureSuccessStatusCode();
        var closed = fixture.Probe.Snapshots.Last(s => s.ExperienceId == exp);
        Assert.NotNull(Assert.Single(closed.Downtimes).TimeEnd);
    }

    [Theory]
    [InlineData("/Reports/AddWorkerReportInfo")]
    [InlineData("/Reports/FillWorkerReportInfo")]
    public async Task Worker_CanStartShiftAndDowntimeBeforeScheduledExperience(string url)
    {
        var exp = await fixture.NewExperience(started: false);
        var scheduledStart = DateTime.Parse(Local(DateTime.Now.AddHours(1)));
        var actualStart = DateTime.Parse(Local(DateTime.Now.AddMinutes(-30)));
        await using (var db = fixture.OpenDb())
        {
            var experience = await db.Experiences.SingleAsync(e => e.ExperienceId == exp);
            experience.TimeStart = scheduledStart;
            experience.TimeEnd = scheduledStart.AddHours(2);
            await db.SaveChangesAsync();
        }

        using var client = fixture.Client();
        (await client.PostAsJsonAsync(url, StartBody(exp, start: actualStart))).EnsureSuccessStatusCode();
        (await client.PostAsJsonAsync("/WorkerDowntimes/Start", StartBody(exp, start: actualStart.AddMinutes(10)))).EnsureSuccessStatusCode();

        await using var saved = fixture.OpenDb();
        var shift = await saved.WorkerReportInfos.SingleAsync(s => s.ExperienceId == exp && s.WorkerId == fixture.OwnWorkerId);
        var downtime = await saved.WorkerDowntimes.SingleAsync(d => d.ExperienceId == exp);
        Assert.Equal(actualStart, shift.TimeStart);
        Assert.True(downtime.TimeStart >= shift.TimeStart && downtime.TimeStart < scheduledStart);
        Assert.Equal(scheduledStart, (await saved.Experiences.SingleAsync(e => e.ExperienceId == exp)).TimeStart);
    }

    [Theory]
    [InlineData("/Reports/AddWorkerReportInfo", 2)]
    [InlineData("/Reports/AddWorkerReportInfo", 18000)]
    [InlineData("/Reports/FillWorkerReportInfo", 2)]
    [InlineData("/Reports/FillWorkerReportInfo", 18000)]
    public async Task ClientLocalClockAheadOfServer_AllowsShiftAndDowntimeLifecycle(string startUrl, int aheadSeconds)
    {
        var exp = await fixture.NewExperience(started: false);
        var clientStart = DateTime.Parse(Local(DateTime.Now.AddSeconds(aheadSeconds)));
        using var client = fixture.Client();
        (await client.PostAsJsonAsync(startUrl, StartBody(exp, start: clientStart))).EnsureSuccessStatusCode();
        var startResponse = await client.PostAsJsonAsync("/WorkerDowntimes/Start", StartBody(exp, start: clientStart.AddMinutes(1)));
        startResponse.EnsureSuccessStatusCode();
        var downtime = (await startResponse.Content.ReadFromJsonAsync<WorkerDowntimeDTO>())!;
        (await client.PostAsJsonAsync("/WorkerDowntimes/End", new
        {
            ExperienceId = exp, WorkerId = fixture.OwnWorkerId, DowntimeId = downtime.Id,
            TimeEnd = Local(clientStart.AddMinutes(2))
        })).EnsureSuccessStatusCode();
        (await client.PostAsJsonAsync("/Reports/FillWorkerReportInfo", new
        {
            ExperienceId = exp, WorkerId = fixture.OwnWorkerId, TimeEnd = Local(clientStart.AddMinutes(3))
        })).EnsureSuccessStatusCode();

        await using var db = fixture.OpenDb();
        var shift = await db.WorkerReportInfos.SingleAsync(s => s.ExperienceId == exp && s.WorkerId == fixture.OwnWorkerId);
        var savedDowntime = await db.WorkerDowntimes.SingleAsync(d => d.Id == downtime.Id);
        Assert.Equal(clientStart, shift.TimeStart);
        Assert.Equal(clientStart.AddMinutes(3), shift.TimeEnd);
        Assert.Equal(clientStart.AddMinutes(1), savedDowntime.TimeStart);
        Assert.Equal(clientStart.AddMinutes(2), savedDowntime.TimeEnd);
        Assert.Equal(DateTimeKind.Unspecified, shift.TimeStart.Kind);
    }

    [Theory]
    [InlineData("/Reports/AddWorkerReportInfo")]
    [InlineData("/Reports/FillWorkerReportInfo")]
    public async Task ClientLocalClockAhead_ShiftCorrectionAndAutomaticDowntimeCloseAreAllowed(string correctionUrl)
    {
        var exp = await fixture.NewExperience(started: false);
        var clientStart = DateTime.Parse(Local(DateTime.Now.AddHours(5)));
        using var client = fixture.Client();
        (await client.PostAsJsonAsync("/Reports/AddWorkerReportInfo", StartBody(exp, start: clientStart))).EnsureSuccessStatusCode();
        (await client.PostAsJsonAsync("/WorkerDowntimes/Start", StartBody(exp, start: clientStart.AddMinutes(10)))).EnsureSuccessStatusCode();
        (await client.PostAsJsonAsync(correctionUrl, StartBody(exp, start: clientStart.AddMinutes(11)))).EnsureSuccessStatusCode();
        (await client.PostAsJsonAsync("/Reports/FillWorkerReportInfo", new
        {
            ExperienceId = exp, WorkerId = fixture.OwnWorkerId, TimeEnd = Local(clientStart.AddMinutes(12))
        })).EnsureSuccessStatusCode();

        await using var db = fixture.OpenDb();
        var shift = await db.WorkerReportInfos.SingleAsync(s => s.ExperienceId == exp && s.WorkerId == fixture.OwnWorkerId);
        var downtime = await db.WorkerDowntimes.SingleAsync(d => d.ExperienceId == exp);
        Assert.Equal(clientStart.AddMinutes(11), shift.TimeStart);
        Assert.Equal(clientStart.AddMinutes(11), downtime.TimeStart);
        Assert.Equal(clientStart.AddMinutes(12), shift.TimeEnd);
        Assert.Equal(shift.TimeEnd, downtime.TimeEnd);
    }

    [Theory]
    [InlineData("Visitor", true)]
    [InlineData("Worker", false)]
    public async Task UnknownRoleOrUnlinkedAccount_IsForbidden(string role, bool linked)
    {
        var exp = await fixture.NewExperience();
        using var client = fixture.Client(role, linked ? fixture.OwnAdminId : int.MaxValue);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync($"/WorkerDowntimes/GetList?experienceId={exp}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsJsonAsync("/WorkerDowntimes/Start", StartBody(exp))).StatusCode);
    }

    [Fact]
    public async Task MissingOrInvalidTargets_HaveExpectedStatus_AndClosedShiftCannotStartDowntime()
    {
        var exp = await fixture.NewExperience(started: false);
        using var client = fixture.Client();
        Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsJsonAsync("/WorkerDowntimes/Start", StartBody(exp))).StatusCode);
        foreach (var id in new[] { 0, -1 })
        {
            Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/WorkerDowntimes/Start", StartBody(exp, id))).StatusCode);
            Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync($"/WorkerDowntimes/GetList?experienceId={exp}&workerId={id}")).StatusCode);
        }
        (await client.PostAsJsonAsync("/Reports/AddWorkerReportInfo", StartBody(exp, start: DateTime.Now.AddHours(-3)))).EnsureSuccessStatusCode();
        (await client.PostAsJsonAsync("/Reports/FillWorkerReportInfo", new
        { ExperienceId = exp, WorkerId = fixture.OwnWorkerId, TimeEnd = Local(DateTime.Now.AddHours(-1)) })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/WorkerDowntimes/Start", StartBody(exp))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsJsonAsync("/WorkerDowntimes/End", new
        { ExperienceId = exp, WorkerId = fixture.OwnWorkerId, DowntimeId = int.MaxValue })).StatusCode);
    }
}
