using Application.Exceptions;
using Application.Managers.Commands.CreateManager;
using Application.Managers.Commands.DeleteManager;
using Application.Managers.Commands.UpdateManager;
using Application.Managers.Queries.GetManagerDescription;
using Application.Managers.Queries.GetManagerList;
using MediatR;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;

namespace WebApi.Controllers
{
    [ApiController]
    [Route("[controller]")]
    [Authorize(Roles = "Admin,SuperAdmin")]
    public class ManagersController : ControllerBase
    {
        private readonly IMediator _mediator;
        private readonly ILogger<ManagersController> _logger;

        public ManagersController(IMediator mediator, ILogger<ManagersController> logger)
        {
            _mediator = mediator;
            _logger = logger;
        }

        [HttpGet("GetList")]
        public async Task<IActionResult> GetManagerList([FromQuery] bool includeArchived, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(new GetManagerListQuery() { IncludeArchived = includeArchived }, cancellationToken);
                return Ok(res);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }

        [HttpGet("GetManager")]
        public async Task<IActionResult> GetManager([FromQuery] int id, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(new GetManagerDescriptionQuery() { Id = id }, cancellationToken);
                return Ok(res);
            }
            catch (NotFoundException ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }

        [HttpPost("AddManager")]
        [Authorize(Roles = "SuperAdmin")]
        public async Task<IActionResult> AddManager([FromBody] CreateManagerCommand command, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(command, cancellationToken);
                return Ok(res);
            }
            catch (Application.Accounts.AccountConflictException ex) { return Conflict(ex.Message); }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return BadRequest(ex.Message);
            }
        }

        [HttpPut("UpdateManager")]
        [Authorize(Roles = "SuperAdmin")]
        public async Task<IActionResult> UpdateManager([FromBody] UpdateManagerCommand command, CancellationToken cancellationToken)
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

        [HttpDelete("DeleteManager")]
        [Authorize(Roles = "SuperAdmin")]
        public async Task<IActionResult> DeleteManager([FromQuery] int id, CancellationToken cancellationToken)
        {
            try
            {
                await _mediator.Send(new DeleteManagerCommand() { Id = id }, cancellationToken);
                return Ok();
            }
            catch (NotFoundException ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }
    }
}
