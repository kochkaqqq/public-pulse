using Application.Accounts;
using Application.Interfaces;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace WebApi.Controllers;

[ApiController]
[Route("Accounts")]
[Authorize(Roles = "Admin,SuperAdmin")]
public class AccountsController(IMediator mediator, IDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<AccountPage>> List([FromQuery] GetAccountsQuery query, CancellationToken ct) =>
        Ok(await mediator.Send(query, ct));

    [HttpGet("LinkCandidates")]
    [Authorize(Roles = "SuperAdmin")]
    public async Task<IActionResult> Candidates(CancellationToken ct) =>
        Ok(await mediator.Send(new GetLinkCandidatesQuery(), ct));

    [HttpGet("{type}/{id:int}")]
    public async Task<IActionResult> Get(string type, int id, CancellationToken ct) =>
        Ok(await mediator.Send(new GetAccountQuery(type, id), ct));

    [HttpGet("/Workers/{id:int}/ApiKey")]
    public async Task<IActionResult> Key(int id, CancellationToken ct)
    {
        var key = await db.Workers.Where(w => w.WorkerId == id).Select(w => w.ApiKey).FirstOrDefaultAsync(ct);
        return key == null ? NotFound() : Ok(new { apiKey = key });
    }

    public record Credentials(string Login, string? Password);
    public record LinkRequest(int AdminId);

    [HttpPost("/Managers/{id:int}/Credentials")]
    [Authorize(Roles = "SuperAdmin")]
    public async Task<IActionResult> CreateCredentials(int id, Credentials request, CancellationToken ct) =>
        Ok(await mediator.Send(new CreateManagerCredentialsCommand(id, request.Login, request.Password ?? ""), ct));

    [HttpPut("/Managers/{id:int}/Credentials")]
    [Authorize(Roles = "SuperAdmin")]
    public async Task<IActionResult> UpdateCredentials(int id, Credentials request, CancellationToken ct) =>
        Ok(await mediator.Send(new UpdateManagerCredentialsCommand(id, request.Login, request.Password), ct));

    [HttpPost("/Managers/{id:int}/LinkAccount")]
    [Authorize(Roles = "SuperAdmin")]
    public async Task<IActionResult> Link(int id, LinkRequest request, CancellationToken ct) =>
        Ok(await mediator.Send(new LinkManagerAccountCommand(id, request.AdminId), ct));
}
