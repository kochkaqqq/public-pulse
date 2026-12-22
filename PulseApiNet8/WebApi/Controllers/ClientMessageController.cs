using Application.ClientMessages.Commands.AddClientMessage;
using Application.ClientMessages.Commands.DeleteClientMessage;
using Application.ClientMessages.Commands.UpdateClientMessage;
using Application.ClientMessages.Queries.GetClientMessage;
using Application.ClientMessages.Queries.GetClientMessageList;
using Application.Exceptions;
using Domain.Filters;
using MediatR;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;

namespace WebApi.Controllers
{
    [ApiController]
    [Route("[controller]")]
    [Authorize]
    public class ClientMessageController : ControllerBase
    {
        private readonly IMediator _mediator;

        public ClientMessageController(IMediator mediator)
        {
            _mediator = mediator;
        }

        [HttpPost("create")]
        public async Task<IActionResult> CreateClientMessage([FromBody] AddClientMessageCommand command)
        {
            try
            {
                await _mediator.Send(command);
                return Ok("Client message created successfully");
            }
            catch
            {
                return BadRequest("Error creating client message");
            }
        }

        [HttpPut("update")]
        public async Task<IActionResult> UpdateClientMessage([FromBody] UpdateClientMessageCommand command)
        {
            try
            {
                await _mediator.Send(command);
                return Ok();
            }
            catch (NotFoundException)
            {
                return NotFound();
            }
            catch
            {
                return BadRequest();
            }
        }

        [HttpDelete("delete")]
        public async Task<IActionResult> DeleteClientMessage([FromQuery] int id)
        {
            try
            {
                await _mediator.Send(new DeleteClientMessageCommand() { Id = id });
                return Ok();
            }
            catch (NotFoundException)
            {
                return NotFound();
            }
            catch
            {
                return BadRequest();
            }
        }

        [HttpGet("clientMessage")]
        public async Task<IActionResult> GetClientMessage([FromQuery] int id)
        {
            try
            {
                var res = await _mediator.Send(new GetClientMessageQuery() { Id = id });
                return Ok(res);
            }
            catch (NotFoundException)
            {
                return NotFound();
            }
            catch
            {
                return BadRequest();
            }
        }

        [HttpPost("clientMessages")]
        public async Task<IActionResult> GetClientMessageList([FromBody] GetClientMessageListQuery query)
        {
            try
            {
                var res = await _mediator.Send(query);
                return Ok(res);
            }
            catch (NotFoundException)
            {
                return NotFound();
            }
            catch
            {
                return BadRequest();
            }
        }
    }
}
