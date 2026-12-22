using Application.Exceptions;
using Application.Interfaces;
using Application.Notifications.Commands.SendNotification;
using Application.Notifications.Commands.SendNotificationToWorkers;
using Application.Notifications.Commands.SendTestNotification;
using Domain.DTO;
using MediatR;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;

namespace WebApi.Controllers
{
    [ApiController]
    [Route("[controller]")]
    [Authorize]
    public class NotificationController : ControllerBase
    {
        private readonly IMediator _mediator;

        public NotificationController(IMediator mediator)
        {
            _mediator = mediator;
        }

        [HttpPost("~/notifications/send")]
        public async Task<IActionResult> SendFirebaseNotification(
            [FromBody] SendNotificationDTO dto,
            [FromServices] IFirebaseNotificationService service,
            CancellationToken ct)
        {
            try
            {
                await service.SendNotificationAsync(dto.Token, dto.Title, dto.Body, dto.Data, ct);
                return Ok(new { message = "Notification sent successfully" });
            }
            catch (Exception ex)
            {
                return Problem(detail: ex.Message);
            }
        }

        [HttpPost("send")]
        public async Task<IActionResult> Send([FromBody] SendNotificationCommand command)
        {
            try
            {
                await _mediator.Send(command);
                return Ok(new { message = "Notification sent successfully" });
            }
            catch (Exception ex)
            {
                return BadRequest(new { error = ex.Message });
            }
        }

        [HttpPost("send-to-workers")]
        public async Task<IActionResult> SendToWorkers([FromBody] SendNotificationToWorkersCommand command)
        {
            try
            {
                await _mediator.Send(command);
                return Ok(new { message = "Notifications sent successfully" });
            }
            catch (Exception ex)
            {
                return BadRequest(new { error = ex.Message });
            }
        }

        [HttpPost("send-test")]
        public async Task<IActionResult> SendTest([FromBody] SendTestNotificationCommand command)
        {
            try
            {
                await _mediator.Send(command);
                return Ok(new { message = "Test notification sent" });
            }
            catch (NotFoundException ex)
            {
                return NotFound(new { error = ex.Message });
            }
            catch (Exception ex)
            {
                return BadRequest(new { error = ex.Message });
            }
        }
    }
}
