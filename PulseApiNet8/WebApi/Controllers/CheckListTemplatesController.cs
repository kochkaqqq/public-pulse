using Application.CheckListTemplates.Commands.CreateCheckListTemplate;
using Application.CheckListTemplates.Commands.DeleteCheckListTemplate;
using Application.CheckListTemplates.Commands.UpdateCheckListTemplate;
using Application.CheckListTemplates.Queries.GetCheckListTemplate;
using Application.CheckListTemplates.Queries.GetCheckListTemplateList;
using Application.Exceptions;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace WebApi.Controllers
{
    [ApiController]
    [Route("[controller]")]
    [Tags("CheckListTemplates")]
    [Authorize]
    public class CheckListTemplatesController : ControllerBase
    {
        private readonly IMediator _mediator;

        public CheckListTemplatesController(IMediator mediator)
        {
            _mediator = mediator;
        }

        [HttpPost("Create")]
        public async Task<IActionResult> Create([FromBody] CreateCheckListTemplateCommand command, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(command, cancellationToken);
                return Ok(res);
            }
            catch (Exception ex)
            {
                return Problem(ex.Message);
            }
        }

        [HttpPut("Update")]
        public async Task<IActionResult> Update([FromBody] UpdateCheckListTemplateCommand command, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(command, cancellationToken);
                return Ok(res);
            }
            catch (NotFoundException)
            {
                return NotFound();
            }
            catch (Exception ex)
            {
                return Problem(ex.Message);
            }
        }

        [HttpDelete("Delete")]
        public async Task<IActionResult> Delete([FromQuery] int id, CancellationToken cancellationToken)
        {
            try
            {
                await _mediator.Send(new DeleteCheckListTemplateCommand { Id = id }, cancellationToken);
                return Ok();
            }
            catch (NotFoundException)
            {
                return NotFound();
            }
        }

        [HttpGet("GetList")]
        public async Task<IActionResult> GetList(CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(new GetCheckListTemplateListQuery(), cancellationToken);
                return Ok(res);
            }
            catch (Exception ex)
            {
                return Problem(ex.Message);
            }
        }

        [HttpGet("Get")]
        public async Task<IActionResult> Get([FromQuery] int id, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(new GetCheckListTemplateQuery { Id = id }, cancellationToken);
                return Ok(res);
            }
            catch (NotFoundException)
            {
                return NotFound();
            }
        }
    }
}
