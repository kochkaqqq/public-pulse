using Application.Interfaces;
using Domain;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace WebApi.Controllers;

[ApiController]
[Route("DeveloperTickets")]
[Authorize(Roles = "SuperAdmin")]
public sealed class DeveloperTicketsController(IDbContext db) : ControllerBase
{
    public sealed record TicketInput(string? Title, string? Description, string? Priority);
    public sealed record Ticket(int Id, DateTimeOffset CreatedAt, string Title, string Description,
        string DeveloperComment, string Status, string Priority);

    [HttpGet]
    public async Task<ActionResult<Ticket[]>> List(CancellationToken ct)
    {
        var tickets = await db.DeveloperTickets.AsNoTracking()
            .OrderByDescending(ticket => ticket.CreatedAt).ThenByDescending(ticket => ticket.Id)
            .ToListAsync(ct);
        return Ok(tickets.Select(ToTicket).ToArray());
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<Ticket>> Get(int id, CancellationToken ct)
    {
        var ticket = await db.DeveloperTickets.AsNoTracking().SingleOrDefaultAsync(ticket => ticket.Id == id, ct);
        return ticket is null ? NotFound() : Ok(ToTicket(ticket));
    }

    [HttpPost]
    public async Task<ActionResult<Ticket>> Create(TicketInput input, CancellationToken ct)
    {
        var priority = Validate(input);
        if (priority is null) return ValidationProblem(ModelState);

        var ticket = new DeveloperTicket
        {
            Title = input.Title!.Trim(),
            Description = input.Description ?? "",
            Priority = priority.Value,
            CreatedAt = DateTimeOffset.UtcNow
        };
        db.DeveloperTickets.Add(ticket);
        await db.SaveChangesAsync(ct);
        return CreatedAtAction(nameof(Get), new { id = ticket.Id }, ToTicket(ticket));
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, TicketInput input, CancellationToken ct)
    {
        var priority = Validate(input);
        if (priority is null) return ValidationProblem(ModelState);

        var title = input.Title!.Trim();
        var description = input.Description ?? "";
        // Apply the transition and editable fields together, without writing a stale comment or archive status.
        var updated = await db.DeveloperTickets.Where(ticket => ticket.Id == id && ticket.Status != DeveloperTicketStatus.Archive)
            .ExecuteUpdateAsync(setters => setters
                .SetProperty(ticket => ticket.Title, title)
                .SetProperty(ticket => ticket.Description, description)
                .SetProperty(ticket => ticket.Priority, priority.Value)
                .SetProperty(ticket => ticket.Status, DeveloperTicketStatus.Open), ct);

        if (updated > 0) return NoContent();
        return await db.DeveloperTickets.AnyAsync(ticket => ticket.Id == id, ct)
            ? Conflict(new { message = "Архивный тикет доступен только для просмотра." })
            : NotFound();
    }

    [HttpPost("{id:int}/archive")]
    public async Task<IActionResult> Archive(int id, CancellationToken ct)
    {
        var updated = await db.DeveloperTickets.Where(ticket => ticket.Id == id && ticket.Status != DeveloperTicketStatus.Archive)
            .ExecuteUpdateAsync(setters => setters.SetProperty(ticket => ticket.Status, DeveloperTicketStatus.Archive), ct);

        if (updated > 0 || await db.DeveloperTickets.AnyAsync(ticket => ticket.Id == id, ct))
            return NoContent();
        return NotFound();
    }

    private DeveloperTicketPriority? Validate(TicketInput input)
    {
        if (string.IsNullOrWhiteSpace(input.Title))
            ModelState.AddModelError(nameof(input.Title), "Введите заголовок.");
        DeveloperTicketPriority? priority = input.Priority switch
        {
            "urgent" => DeveloperTicketPriority.Urgent,
            "moderate" => DeveloperTicketPriority.Moderate,
            "planned" => DeveloperTicketPriority.Planned,
            _ => null
        };
        if (priority is null)
            ModelState.AddModelError(nameof(input.Priority), "Выберите приоритет.");
        return ModelState.IsValid ? priority : null;
    }

    private static Ticket ToTicket(DeveloperTicket ticket) =>
        new(ticket.Id, ticket.CreatedAt, ticket.Title, ticket.Description, ticket.DeveloperComment,
            DeveloperTicket.StatusValue(ticket.Status), DeveloperTicket.PriorityValue(ticket.Priority));
}
