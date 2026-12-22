using Application.Exceptions;
using Application.Workers.Commands.CreateWorker;
using Application.Workers.Commands.DeleteWorker;
using Application.Workers.Commands.UpdateFcmToken;
using Application.Workers.Commands.UpdateWorker;
using Application.Workers.Queries.GetFreeWorkersByDate;
using Application.Workers.Queries.GetWorkerByApiKey;
using Application.Workers.Queries.GetWorkerDetails;
using Application.Workers.Queries.GetWorkerDTOList;
using Application.Workers.Queries.GetWorkerList;
using Application.Workers.Queries.GetWorkerStats;
using Application.Workers.Queries.GetWorkerFinancialStats;
using Application.Workers.Queries.GetWorkerExperienceStats;
using Application.Workers.Queries.GetWorkerSkipStats;
using Application.Workers.Queries.GetWorkerReviewStats;
using MediatR;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;

namespace WebApi.Controllers
{
    [ApiController]
    [Route("[controller]")]
    [Authorize]
    public class WorkersController : ControllerBase
    {
        private readonly IMediator _mediator;
        private readonly ILogger<WorkersController> _logger;

        public WorkersController(IMediator mediator, ILogger<WorkersController> logger)
        {
            _mediator = mediator;
            _logger = logger;
        }

        [HttpPost("GetList")]
        public async Task<IActionResult> GetWorkerList(CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(new GetWorkerListQuery(), cancellationToken);
                return Ok(res);
            }
            catch (NotFoundException ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }

        [HttpGet("GetWorkerDTOList")]
        public async Task<IActionResult> GetWorkerDTOList([FromQuery] bool includeArchived, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(new GetWorkerDTOListQuery() { IncludeArchived = includeArchived }, cancellationToken);
                return Ok(res);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return Problem();
            }
        }

        [HttpGet("GetWorker")]
        public async Task<IActionResult> GetWorker([FromQuery] int id, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(new GetWorkerDetailsQuery() { Id = id }, cancellationToken);
                return Ok(res);
            }
            catch (NotFoundException ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }

        [HttpPost("AddWorker")]
        [Authorize(Roles = "SuperAdmin")]
        public async Task<IActionResult> AddWorker([FromBody] CreateWorkerCommand command, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(command, cancellationToken);
                return Ok(res);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return BadRequest(ex.Message);
            }
        }

        [HttpPut("UpdateWorker")]
        [Authorize(Roles = "SuperAdmin")]
        public async Task<IActionResult> UpdateWorker([FromBody] UpdateWorkerCommand command, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(command, cancellationToken);
                return Ok(res);
            }
            catch (NotFoundException ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }

        [HttpDelete("DeleteWorker")]
        [Authorize(Roles = "SuperAdmin")]
        public async Task<IActionResult> DeleteWorker([FromQuery] int id, CancellationToken cancellationToken)
        {
            try
            {
                await _mediator.Send(new DeleteWorkerCommand() { Id = id }, cancellationToken);
                return Ok();
            }
            catch (NotFoundException ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }

        [HttpGet("GetWorkerByApiKey")]
        public async Task<IActionResult> GetWorkerByApiKey([FromQuery] string apiKey, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(new GetWorkerByApiKeyQuery() { ApiKey = apiKey });
                return Ok(res);
            }
            catch (NotFoundException ex)
            {
                return NotFound(ex.Message);
            }
        }

        [HttpGet("GetStats")]
        public async Task<IActionResult> GetStats([FromQuery] int workerId, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(new GetWorkerStatsQuery() { WorkerId = workerId }, cancellationToken);
                return Ok(res);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return Problem();
            }
        }

        [HttpGet("GetFreeWorkersByDate")]
        public async Task<IActionResult> GetFreeWorkersByDate([FromQuery] DateTime date, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(new GetFreeWorkersByDateQuery() { Date = date });
                return Ok(res);
            }
            catch
            {
                return Problem();
            }
        }

        [HttpPut("UpdateFcmToken")]
        public async Task<IActionResult> UpdateFcmToken([FromBody] UpdateFcmTokenCommand command, CancellationToken ct)
        {
            try
            {
                await _mediator.Send(command, ct);
                return Ok(new { message = "FCM token updated" });
            }
            catch (NotFoundException ex)
            {
                return NotFound(ex.Message);
            }
        }

        [HttpGet("GetFinancialStats")]
        public async Task<IActionResult> GetFinancialStats([FromQuery] GetWorkerFinancialStatsQuery query, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(query, cancellationToken);
                return Ok(res);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return Problem();
            }
        }

        [HttpGet("GetExperienceStats")]
        public async Task<IActionResult> GetExperienceStats([FromQuery] GetWorkerExperienceStatsQuery query, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(query, cancellationToken);
                return Ok(res);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return Problem();
            }
        }

        [HttpGet("GetSkipStats")]
        public async Task<IActionResult> GetSkipStats([FromQuery] GetWorkerSkipStatsQuery query, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(query, cancellationToken);
                return Ok(res);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return Problem();
            }
        }

        [HttpGet("GetReviewStats")]
        public async Task<IActionResult> GetReviewStats([FromQuery] GetWorkerReviewStatsQuery query, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(query, cancellationToken);
                return Ok(res);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return Problem();
            }
        }
    }
}
