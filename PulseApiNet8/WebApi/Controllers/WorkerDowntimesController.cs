using Application.Interfaces;
using Application.WorkerDowntimes.Commands.EndWorkerDowntime;
using Application.WorkerDowntimes.Commands.StartWorkerDowntime;
using Application.WorkerDowntimes.DTO;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using WebApi.Models;

namespace WebApi.Controllers;

[ApiController]
[Route("[controller]")]
[Authorize]
[WorkerShiftExceptionFilter]
public class WorkerDowntimesController(IMediator mediator, IDbContext db, IWorkerShiftAccess access) : ControllerBase
{
    [HttpPost("Start")]
    public async Task<IActionResult> Start([FromBody] StartWorkerDowntimeCommand command, CancellationToken cancellationToken)
        => Ok(await mediator.Send(command, cancellationToken));

    [HttpPost("End")]
    public async Task<IActionResult> End([FromBody] EndWorkerDowntimeCommand command, CancellationToken cancellationToken)
    {
        var result = await mediator.Send(command, cancellationToken);
        return result == null ? NotFound(new { message = "Активный простой не найден." }) : Ok(result);
    }

    [HttpGet("GetActive")]
    public async Task<IActionResult> GetActive([FromQuery] int experienceId, [FromQuery] int workerId, CancellationToken cancellationToken)
    {
        Application.WorkerDowntimes.WorkerShiftRules.ValidateIds(experienceId, workerId);
        await access.EnsureAccessAsync(experienceId, workerId, cancellationToken);
        var downtime = await db.WorkerDowntimes.AsNoTracking()
            .Where(d => d.ExperienceId == experienceId && d.WorkerId == workerId && d.TimeEnd == null)
            .OrderByDescending(d => d.TimeStart).FirstOrDefaultAsync(cancellationToken);
        return Ok(downtime == null ? null : WorkerDowntimeDTO.FromEntity(downtime));
    }

    [HttpGet("GetList")]
    public async Task<IActionResult> GetList([FromQuery] int experienceId, [FromQuery] int? workerId, CancellationToken cancellationToken)
    {
        var effectiveWorkerId = await access.EnsureAccessAsync(experienceId, workerId, cancellationToken);
        var query = db.WorkerDowntimes.AsNoTracking().Where(d => d.ExperienceId == experienceId);
        if (effectiveWorkerId.HasValue) query = query.Where(d => d.WorkerId == effectiveWorkerId.Value);
        var list = await query.OrderBy(d => d.TimeStart).ToListAsync(cancellationToken);
        return Ok(list.Select(WorkerDowntimeDTO.FromEntity).ToList());
    }
}
