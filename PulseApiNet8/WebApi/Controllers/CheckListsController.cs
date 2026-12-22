using Application.CheckLists.Commands.UpsertExperienceCheckList;
using Application.Exceptions;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace WebApi.Controllers
{
    [ApiController]
    [Route("experiences")]
    [Tags("CheckLists")]
    [Authorize]
    public class CheckListsController : ControllerBase
    {
        private readonly IMediator _mediator;

        public CheckListsController(IMediator mediator)
        {
            _mediator = mediator;
        }

        [HttpPost("UpsertCheckList")]
        public async Task<IActionResult> UpsertCheckList([FromBody] UpsertExperienceCheckListCommand command, CancellationToken cancellationToken)
        {
            try
            {
                command.IsWorker = User.IsInRole("Worker");
                var res = await _mediator.Send(command, cancellationToken);
                return Ok(res);
            }
            catch (NotFoundException)
            {
                return NotFound();
            }
            catch (NoAccessException ex)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { message = ex.Message, detail = ex.Message });
            }
            catch (Exception ex)
            {
                return Problem(ex.Message);
            }
        }
    }
}
