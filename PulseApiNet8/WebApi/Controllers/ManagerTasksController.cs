using Application.Exceptions;
using Application.ManagerTasks.Commands.CreateManagerTask;
using Application.ManagerTasks.Commands.DeleteManagerTask;
using Application.ManagerTasks.Commands.ToggleCompleteManagerTask;
using Application.ManagerTasks.Commands.UpdateManagerTask;
using Application.ManagerTasks.Queries.GetMyManagerTasks;
using Application.ManagerTasks.Queries.GetSubordinateTasks;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System;
using System.Security.Claims;
using System.Threading;
using System.Threading.Tasks;

namespace WebApi.Controllers
{
    [ApiController]
    [Route("[controller]")]
    [Authorize]
    public class ManagerTasksController : ControllerBase
    {
        private readonly IMediator _mediator;
        private readonly ILogger<ManagerTasksController> _logger;

        public ManagerTasksController(IMediator mediator, ILogger<ManagerTasksController> logger)
        {
            _mediator = mediator;
            _logger = logger;
        }

        private int GetCurrentAdminId()
        {
            var val = User.FindFirst("adminId")?.Value;
            return int.TryParse(val, out var id) ? id : 0;
        }

        [HttpGet("{id:int}")]
        [ServiceFilter(typeof(WebApi.Models.ChatApiFilter))]
        public async Task<IActionResult> GetTask(int id, [FromServices] Application.Chats.ChatAccessPolicy access,
            [FromServices] Application.Interfaces.IDbContext db, CancellationToken ct)
        {
            var actor = WebApi.Models.ChatIdentity.Actor(User);
            await access.EnsureSessionAsync(actor, ct);
            if (!await Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.ContainsAsync(access.ManagementIds, actor.AdminId, ct))
                throw Application.Chats.ChatException.Unavailable();
            var task = await Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.SingleOrDefaultAsync(
                Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.IgnoreQueryFilters(db.ManagerTasks)
                    .Where(t => t.ManagerTaskId == id), ct) ?? throw Application.Chats.ChatException.Unavailable();
            return Ok(new { task.ManagerTaskId, task.CreatorManagerId, task.AssigneeManagerId, task.Text, task.DesiredResult,
                task.CreatedAt, task.Deadline, task.IsCompleted, task.CompletedAt, task.IsArchive });
        }

        [HttpGet("GetMyTasks")]
        public async Task<IActionResult> GetMyTasks(CancellationToken cancellationToken)
        {
            try
            {
                var adminId = GetCurrentAdminId();
                var result = await _mediator.Send(new GetMyManagerTasksQuery { AdminId = adminId }, cancellationToken);
                return Ok(result);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to get tasks for manager");
                return Problem(ex.Message);
            }
        }

        [HttpGet("GetSubordinateTasks")]
        [Authorize(Roles = "SuperAdmin")]
        public async Task<IActionResult> GetSubordinateTasks(
            [FromQuery] int? assigneeManagerId,
            [FromQuery] bool? isCompleted,
            [FromQuery] DateTime? fromDate,
            [FromQuery] DateTime? toDate,
            CancellationToken cancellationToken)
        {
            try
            {
                var query = new GetSubordinateTasksQuery
                {
                    AssigneeManagerId = assigneeManagerId,
                    IsCompleted = isCompleted,
                    FromDate = fromDate,
                    ToDate = toDate,
                };
                var result = await _mediator.Send(query, cancellationToken);
                return Ok(result);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to get subordinate tasks");
                return Problem(ex.Message);
            }
        }

        [HttpPost("CreateTask")]
        public async Task<IActionResult> CreateTask([FromBody] CreateManagerTaskCommand command, CancellationToken cancellationToken)
        {
            try
            {
                command.CreatorAdminId = GetCurrentAdminId();
                var result = await _mediator.Send(command, cancellationToken);
                return Ok(result);
            }
            catch (NotFoundException ex)
            {
                return NotFound(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to create manager task");
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPut("UpdateTask")]
        public async Task<IActionResult> UpdateTask([FromBody] UpdateManagerTaskCommand command, CancellationToken cancellationToken)
        {
            try
            {
                command.CurrentAdminId = GetCurrentAdminId();
                command.IsSuperAdmin = User.IsInRole("SuperAdmin");
                var result = await _mediator.Send(command, cancellationToken);
                return Ok(result);
            }
            catch (NoAccessException ex)
            {
                return StatusCode(403, new { message = ex.Message });
            }
            catch (NotFoundException ex)
            {
                return NotFound(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to update manager task {Id}", command.ManagerTaskId);
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPost("ToggleComplete/{id}")]
        public async Task<IActionResult> ToggleComplete(int id, [FromBody] ToggleCompleteRequest? req, CancellationToken cancellationToken)
        {
            try
            {
                var command = new ToggleCompleteManagerTaskCommand
                {
                    ManagerTaskId = id,
                    IsCompleted = req?.IsCompleted,
                };
                var result = await _mediator.Send(command, cancellationToken);
                return Ok(result);
            }
            catch (NotFoundException ex)
            {
                return NotFound(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to toggle completion for manager task {Id}", id);
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpDelete("DeleteTask/{id}")]
        public async Task<IActionResult> DeleteTask(int id, CancellationToken cancellationToken)
        {
            try
            {
                var command = new DeleteManagerTaskCommand
                {
                    ManagerTaskId = id,
                    CurrentAdminId = GetCurrentAdminId(),
                    IsSuperAdmin = User.IsInRole("SuperAdmin"),
                };
                await _mediator.Send(command, cancellationToken);
                return Ok();
            }
            catch (NoAccessException ex)
            {
                return StatusCode(403, new { message = ex.Message });
            }
            catch (NotFoundException ex)
            {
                return NotFound(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to delete manager task {Id}", id);
                return BadRequest(new { message = ex.Message });
            }
        }
    }

    public class ToggleCompleteRequest
    {
        public bool? IsCompleted { get; set; }
    }
}
