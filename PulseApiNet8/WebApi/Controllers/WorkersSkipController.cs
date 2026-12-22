using Application.Exceptions;
using Application.WorkerSkips.Commands.CreateWorkerSkip;
using Application.WorkerSkips.Commands.DeleteWorkerSkip;
using Application.WorkerSkips.Commands.UpdateWorkerSkip;
using Application.WorkerSkips.Queries.GetListByDay;
using Domain;
using MediatR;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;

namespace WebApi.Controllers
{
    [ApiController]
    [Route("[controller]")]
    [Authorize]
    public class WorkersSkipController : ControllerBase
    {
        private readonly IMediator _mediator;

        public WorkersSkipController(IMediator mediator)
        {
            _mediator = mediator;
        }

        [HttpPost("create")]
        public async Task<IActionResult> CreateWorkerSkip([FromBody] CreateWorkerSkipCommand command)
        {
            try
            {
                await _mediator.Send(command);
                return Ok();
            }
            catch
            {
                return BadRequest();
            }
        }

        [HttpPost("delete")]
        public async Task<IActionResult> DeleteWorkerSkip([FromBody] DeleteWorkerSkipCommand command)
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

        [HttpPut("update")]
        public async Task<IActionResult> UpdateWorkerSkip([FromBody] UpdateWorkerSkipCommand command)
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

        [HttpPost("workerSkips")]
        public async Task<IActionResult> GetList([FromBody] GetListByDayQuery query)
        {
            try
            {
                var res = await _mediator.Send(query);
                return Ok(res);
            }
            catch
            {
                return BadRequest();
            }
        }
    }
}
