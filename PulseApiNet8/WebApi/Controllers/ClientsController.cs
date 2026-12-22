using Application.Exceptions;
using Application.Objects.Commands.CreateObject;
using Application.Objects.Commands.DeleteObject;
using Application.Objects.Commands.UpdateObject;
using Application.Objects.Queries.GetClientsQuantity;
using Application.Objects.Queries.GetObjectDetails;
using Application.Objects.Queries.GetObjectDTOList;
using Application.Objects.Queries.GetSelectionClientList;
using Application.Objects.Queries.GetParentClientSelectionList;
using Application.Objects.Queries.GetClientExperienceStats;
using Application.Objects.Queries.GetClientRequestStats;
using Application.Objects.Queries.GetClientLaborStats;
using MediatR;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;

namespace WebApi.Controllers
{
    [ApiController]
    [Route("[controller]")]
    [Authorize]
    public class ClientsController : ControllerBase
    {
        private readonly IMediator _mediator;
        private readonly ILogger<ClientsController> _logger;

        public ClientsController(IMediator mediator, ILogger<ClientsController> logger)
        {
            _mediator = mediator;
            _logger = logger;
        }

        [HttpPost("GetList")]
        public async Task<IActionResult> GetClientDTOList([FromBody] GetClientDTOListQuery query, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(query, cancellationToken);
                return Ok(res);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }

        [HttpGet("GetClient")]
        public async Task<IActionResult> GetClient([FromQuery] int id, CancellationToken cancellationToken, [FromQuery] bool includeArchive = false)
        {
            try
            {
                var res = await _mediator.Send(new GetObjectDetailsQuery() { Id = id, IncludeArchive = includeArchive }, cancellationToken);
                return Ok(res);
            }
            catch (NotFoundException ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }

        [HttpPost("AddClient")]
        public async Task<IActionResult> AddClient([FromBody] CreateObjectCommand command, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(command, cancellationToken);
                return Ok(res);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }

        [HttpPut("UpdateClient")]
        public async Task<IActionResult> UpdateClient([FromBody] UpdateObjectCommand command, CancellationToken cancellationToken)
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

        [HttpDelete("DeleteClient")]
        public async Task<IActionResult> DeleteClient([FromQuery] int id, CancellationToken cancellationToken)
        {
            try
            {
                await _mediator.Send(new DeleteObjectCommand() { ClientId = id }, cancellationToken);
                return Ok();
            }
            catch (NotFoundException ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }

        [HttpGet("GetQuantity")]
        public async Task<IActionResult> GetQuantity(CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(new GetClientsQuantityQuery());
                return Ok(res);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return Problem(ex.Message);
            }
        }

        [HttpGet("GetSelectionDTOList")]
        public async Task<IActionResult> GetSelectionList(CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(new GetSelectionClientListQuery(), cancellationToken);
                return Ok(res);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return Problem(ex.Message);
            }
        }

        [HttpGet("GetParentSelectionList")]
        public async Task<IActionResult> GetParentSelectionList(CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(new GetParentClientSelectionListQuery(), cancellationToken);
                return Ok(res);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return Problem(ex.Message);
            }
        }

        [HttpGet("GetExperienceStats")]
        public async Task<IActionResult> GetExperienceStats([FromQuery] GetClientExperienceStatsQuery query, CancellationToken cancellationToken)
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

        [HttpGet("GetRequestStats")]
        public async Task<IActionResult> GetRequestStats([FromQuery] GetClientRequestStatsQuery query, CancellationToken cancellationToken)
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

        [HttpGet("GetLaborStats")]
        public async Task<IActionResult> GetLaborStats([FromQuery] GetClientLaborStatsQuery query, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(query, cancellationToken);
                return Ok(res);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return Problem(ex.Message);
            }
        }
    }
}
