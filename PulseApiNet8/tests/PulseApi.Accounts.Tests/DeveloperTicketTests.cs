using System.Net;
using System.Net.Http.Json;
using Domain;
using Microsoft.EntityFrameworkCore;
using WebApi.Controllers;
using Xunit;

namespace PulseApi.Accounts.Tests;

public sealed class DeveloperTicketTests(AccountFixture fixture) : IClassFixture<AccountFixture>
{
    private const string Tickets = "/DeveloperTickets";

    [Fact]
    public async Task Every_ticket_endpoint_requires_SuperAdmin()
    {
        using var anonymous = fixture.Client();
        anonymous.DefaultRequestHeaders.Authorization = null;
        using var admin = fixture.Client("Admin");
        var input = new { title = "Ticket", priority = "urgent" };

        foreach (var (client, expected) in new[] { (anonymous, HttpStatusCode.Unauthorized), (admin, HttpStatusCode.Forbidden) })
        {
            Assert.Equal(expected, (await client.GetAsync(Tickets)).StatusCode);
            Assert.Equal(expected, (await client.GetAsync($"{Tickets}/1")).StatusCode);
            Assert.Equal(expected, (await client.PostAsJsonAsync(Tickets, input)).StatusCode);
            Assert.Equal(expected, (await client.PutAsJsonAsync($"{Tickets}/1", input)).StatusCode);
            Assert.Equal(expected, (await client.PostAsync($"{Tickets}/1/archive", null)).StatusCode);
        }
    }

    [Theory]
    [InlineData("  ", "urgent")]
    [InlineData(null, "moderate")]
    [InlineData("Ticket", null)]
    [InlineData("Ticket", "unknown")]
    public async Task Title_and_priority_are_required(string? title, string? priority)
    {
        using var client = fixture.Client();
        var input = new { title, priority };
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(Tickets, input)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PutAsJsonAsync($"{Tickets}/1", input)).StatusCode);
    }

    [Fact]
    public async Task Tickets_are_shared_and_editing_waiting_tickets_preserves_the_developer_comment()
    {
        using var author = fixture.Client();
        using var other = fixture.Client(id: await AddSuperAdmin());
        var response = await author.PostAsJsonAsync(Tickets, new
        {
            title = "  Новый тикет  ",
            priority = "planned",
            status = "Archive",
            developerComment = "spoofed"
        });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var created = (await response.Content.ReadFromJsonAsync<DeveloperTicketsController.Ticket>())!;
        Assert.Equal("Новый тикет", created.Title);
        Assert.Equal("", created.Description);
        Assert.Equal("", created.DeveloperComment);
        Assert.Equal("open", created.Status);
        Assert.Equal("planned", created.Priority);

        var path = $"{Tickets}/{created.Id}";
        var list = await other.GetFromJsonAsync<DeveloperTicketsController.Ticket[]>(Tickets);
        Assert.Contains(list!, ticket => ticket.Id == created.Id);

        await using var db = fixture.OpenDb();
        const string comment = "Исправление готово";
        Assert.Equal(1, await db.Database.ExecuteSqlInterpolatedAsync($"""
            UPDATE public."DeveloperTickets"
            SET "Status" = 'waitingApprove', "DeveloperComment" = {comment}
            WHERE "Id" = {created.Id} AND "Status" = 'open'
            """));
        Assert.Equal("waitingApprove", (await other.GetFromJsonAsync<DeveloperTicketsController.Ticket>(path))!.Status);

        var edit = new { title = "Уточнённый тикет", description = "Подробности", priority = "urgent", developerComment = "spoofed" };
        Assert.Equal(HttpStatusCode.NoContent, (await other.PutAsJsonAsync(path, edit)).StatusCode);
        var edited = (await author.GetFromJsonAsync<DeveloperTicketsController.Ticket>(path))!;
        Assert.Equal("open", edited.Status);
        Assert.Equal(edit.title, edited.Title);
        Assert.Equal(edit.description, edited.Description);
        Assert.Equal(edit.priority, edited.Priority);
        Assert.Equal(comment, edited.DeveloperComment);

        await db.Database.ExecuteSqlInterpolatedAsync($"""
            UPDATE public."DeveloperTickets" SET "Status" = 'waitingApprove' WHERE "Id" = {created.Id}
            """);
        Assert.Equal(HttpStatusCode.NoContent, (await other.PostAsync($"{path}/archive", null)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await author.PostAsync($"{path}/archive", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await other.PutAsJsonAsync(path, edit)).StatusCode);
        var archived = (await author.GetFromJsonAsync<DeveloperTicketsController.Ticket>(path))!;
        Assert.Equal("Archive", archived.Status);
        Assert.Equal(comment, archived.DeveloperComment);

        const string missing = Tickets + "/2147483647";
        Assert.Equal(HttpStatusCode.NotFound, (await other.GetAsync(missing)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await other.PutAsJsonAsync(missing, edit)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await other.PostAsync($"{missing}/archive", null)).StatusCode);
    }

    [Fact]
    public async Task An_edit_racing_with_archive_cannot_reopen_the_ticket()
    {
        using var client = fixture.Client();
        var created = await client.PostAsJsonAsync(Tickets, new { title = "Ticket", priority = "moderate" });
        var path = created.Headers.Location!;
        var archive = client.PostAsync($"{path}/archive", null);
        var edit = client.PutAsJsonAsync(path, new { title = "Updated", priority = "urgent" });
        Assert.Equal(HttpStatusCode.NoContent, (await archive).StatusCode);
        Assert.Contains((await edit).StatusCode, new[] { HttpStatusCode.NoContent, HttpStatusCode.Conflict });
        Assert.Equal("Archive", (await client.GetFromJsonAsync<DeveloperTicketsController.Ticket>(path))!.Status);
    }

    private async Task<int> AddSuperAdmin()
    {
        await using var db = fixture.OpenDb();
        var role = await db.Roles.SingleAsync(role => role.Name == "SuperAdmin");
        var admin = new Admin { Login = $"tickets-super-{Guid.NewGuid():N}" };
        admin.AdminRoles.Add(new AdminRole { Admin = admin, Role = role });
        db.Admins.Add(admin);
        await db.SaveChangesAsync();
        return admin.AdminId;
    }
}
