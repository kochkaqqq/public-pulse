using Application.CommonQueries.GetHomePageStats;
using Application.CommonQueries.GetDashboardStats;
using MediatR;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;

namespace WebApi.Controllers
{
    [ApiController]
    [Route("[controller]")]
    [Authorize]
    public class StatsController : ControllerBase
    {
        private readonly IMediator _mediator;
        private readonly ILogger<StatsController> _logger;

        public StatsController(IMediator mediator, ILogger<StatsController> logger)
        {
            _mediator = mediator;
            _logger = logger;
        }

        [HttpGet("HomePage")]
        public async Task<IActionResult> HomePage(CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(new GetHomePageStatsQuery());
                return Ok(res);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return Problem(ex.Message);
            }
        }

        [HttpGet("Dashboard")]
        public async Task<IActionResult> Dashboard(CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(new GetDashboardStatsQuery(), cancellationToken);
                return Ok(res);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return Problem(ex.Message);
            }
        }

        [HttpGet("Dashboard/Worker")]
        [Authorize(Roles = ExperienceWorkAssessmentsController.ManagementRoles)]
        public async Task<ActionResult<WorkerDashboardStats>> WorkerDashboard(
            [FromQuery] int workerId, [FromQuery] DateOnly? from, [FromQuery] DateOnly? to,
            CancellationToken cancellationToken)
        {
            if (workerId <= 0 || from is null || to is null || from > to)
                return BadRequest("Укажите сотрудника и корректный период.");

            return Ok(await _mediator.Send(new GetWorkerDashboardStatsQuery(workerId, from.Value, to.Value), cancellationToken));
        }
    }
}
