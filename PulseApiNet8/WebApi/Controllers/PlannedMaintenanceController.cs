using Application.PlannedMaintenances.Commands.DeletePlannedMaintenanceItem;
using Application.PlannedMaintenances.Commands.UpdatePlannedMaintenanceItemDescription;
using Application.PlannedMaintenances.Commands.UpsertPlannedMaintenanceItem;
using Application.PlannedMaintenances.Queries.GetClientPlannedMaintenances;
using Application.PlannedMaintenances.Queries.GetPlannedMaintenanceGrid;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using System;
using System.Threading;
using System.Threading.Tasks;

namespace WebApi.Controllers
{
    [ApiController]
    [Route("[controller]")]
    [Authorize]
    public class PlannedMaintenanceController : ControllerBase
    {
        private readonly IMediator _mediator;
        private readonly ILogger<PlannedMaintenanceController> _logger;

        public PlannedMaintenanceController(IMediator mediator, ILogger<PlannedMaintenanceController> logger)
        {
            _mediator = mediator;
            _logger = logger;
        }

        [HttpGet("GetGrid")]
        public async Task<IActionResult> GetGrid(
            [FromQuery] int? year,
            [FromQuery] string? search,
            [FromQuery] bool showWithoutMaintenance = false,
            CancellationToken cancellationToken = default)
        {
            try
            {
                var query = new GetPlannedMaintenanceGridQuery
                {
                    Year = year ?? DateTime.Now.Year,
                    Search = search,
                    ShowWithoutMaintenance = showWithoutMaintenance,
                };
                var result = await _mediator.Send(query, cancellationToken);
                return Ok(result);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to get planned maintenance grid");
                return Problem(ex.Message);
            }
        }

        [HttpGet("GetClientMaintenances/{clientId}")]
        public async Task<IActionResult> GetClientMaintenances(
            int clientId,
            [FromQuery] int? year,
            CancellationToken cancellationToken = default)
        {
            try
            {
                var query = new GetClientPlannedMaintenancesQuery
                {
                    ClientId = clientId,
                    Year = year,
                };
                var result = await _mediator.Send(query, cancellationToken);
                return Ok(result);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to get client planned maintenances for client {ClientId}", clientId);
                return Problem(ex.Message);
            }
        }

        [HttpPost("UpsertItem")]
        public async Task<IActionResult> UpsertItem(
            [FromBody] UpsertPlannedMaintenanceItemCommand command,
            CancellationToken cancellationToken = default)
        {
            try
            {
                var result = await _mediator.Send(command, cancellationToken);
                return Ok(result);
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to upsert planned maintenance item");
                return Problem(ex.Message);
            }
        }

        [HttpPut("UpdateItemDescription")]
        public async Task<IActionResult> UpdateItemDescription(
            [FromBody] UpdatePlannedMaintenanceItemDescriptionCommand command,
            CancellationToken cancellationToken = default)
        {
            try
            {
                var result = await _mediator.Send(command, cancellationToken);
                return Ok(result);
            }
            catch (ArgumentException ex)
            {
                return NotFound(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to update planned maintenance item description");
                return Problem(ex.Message);
            }
        }

        [HttpDelete("DeleteItem/{itemId}")]
        public async Task<IActionResult> DeleteItem(
            int itemId,
            CancellationToken cancellationToken = default)
        {
            try
            {
                var result = await _mediator.Send(new DeletePlannedMaintenanceItemCommand { ItemId = itemId }, cancellationToken);
                return Ok(result);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to delete planned maintenance item {ItemId}", itemId);
                return Problem(ex.Message);
            }
        }
    }
}
