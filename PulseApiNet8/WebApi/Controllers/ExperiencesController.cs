using Application.Exceptions;
using Application.AdditionalWorks.Commands.UpsertAdditionalWork;
using Application.AdditionalWorks.Commands.DeleteAdditionalWork;
using Application.Experiences.Commands.AssignWorkersToClientExperiences;
using Application.Experiences.Commands.CreateExperience;
using Application.Experiences.Commands.DeleteExperience;
using Application.Experiences.Commands.UpdateExperience;
using Application.Experiences.Queries.GetExperienceDetails;
using Application.Experiences.Queries.GetExperienceDTOList;
using Application.Experiences.Queries.GetExperienceFile;
using Application.Experiences.Queries.GetExperienceGanttListByDate;
using Application.Experiences.Queries.GetExperienceMobileList;
using Application.Experiences.Queries.GetExperiencePlanTableDTOList;
using Application.Experiences.Queries.GetExperienceSelectionList;
using Application.Reports.Commands.UpdateReportStatus;
using MediatR;
using Microsoft.AspNetCore.Mvc;
using WebApi.Services;
using Microsoft.AspNetCore.Authorization;

namespace WebApi.Controllers
{
    [ApiController]
    [Route("[controller]")]
    [Authorize]
    public class ExperiencesController : ControllerBase
    {
        private readonly IMediator _mediator;
        private readonly ILogger<ExperiencesController> _logger;
        private readonly IS3Service _s3Service;

        public ExperiencesController(IMediator mediator, ILogger<ExperiencesController> logger, IS3Service s3Service)
        {
            _mediator = mediator;
            _logger = logger;
            _s3Service = s3Service;
        }

        [HttpPost("GetList")]
        public async Task<IActionResult> GetExperienceList([FromBody] GetExperinceDTOListQuery request, CancellationToken cancellationToken)
        {
            if ((request.ExperienceFilter?.WorkAssessment != null || request.ExperienceFilter?.WorkAssessmentReasons is { Length: > 0 })
                && !ExperienceWorkAssessmentsController.ManagementRoles.Split(',').Any(User.IsInRole))
                return Forbid();

            try
            {
                var res = await _mediator.Send(request, cancellationToken);
                return Ok(res);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }

        [HttpPost("GetMobileList")]
        public async Task<IActionResult> GetMobileList([FromBody] GetExperienceMobileListQuery request, CancellationToken cancellation)
        {
            try
            {
                var res = await _mediator.Send(request, cancellation);
                return Ok(res);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }

        [HttpPost("GetPlanListDTO")]
        public async Task<IActionResult> GetPlanListDTO([FromBody] GetExperiencePlanTableDTOListQuery query, CancellationToken cancellationToken)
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

        [HttpGet("GetExperience")]
        public async Task<IActionResult> GetExperience([FromQuery] int id, CancellationToken cancellationToken, [FromQuery] bool includeArchive = false)
        {
            try
            {
                var res = await _mediator.Send(new GetExperienceDetailsQuery() { Id = id, IncludeArchive = includeArchive }, cancellationToken);
                return Ok(res);
            }
            catch (NotFoundException ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }

        [HttpGet("GetExperienceGantDTOList")]
        public async Task<IActionResult> GetExperienceGantDTOList([FromQuery] int day, [FromQuery] int month, [FromQuery] int year, CancellationToken cancellationToken)
        {
            var date = new DateTime(year, month, day);
            var res = await _mediator.Send(new GetExperienceGanttListByDateQuery() { Date = date });
            return Ok(res);
        }

        [HttpGet("GetFiles")]
        public async Task<IActionResult> GetFiles([FromQuery] int experienceId, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(new GetExperienceFilesQuery() { ExperienceId = experienceId });
                return Ok(res);
            }
            catch (NotFoundException)
            {
                return NotFound(experienceId);
            }
        }

        [HttpPost("AddExperience")]
        public async Task<IActionResult> AddExperience([FromBody] CreateExperienceCommand command, CancellationToken cancellationToken)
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

        [HttpPut("UpdateExperience")]
        public async Task<IActionResult> UpdateExperience([FromBody] UpdateExperienceCommand command, CancellationToken cancellationToken)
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

        [HttpDelete("DeleteExperience")]
        public async Task<IActionResult> DeleteExperience([FromQuery] int id, CancellationToken cancellationToken)
        {
            try
            {
                var result = await _mediator.Send(new DeleteExperienceCommand() { Id = id }, cancellationToken);
                foreach (var s3Key in result.S3Keys)
                {
                    try { await _s3Service.DeleteFileAsync(s3Key); } catch { }
                }
                return Ok();
            }
            catch (NotFoundException ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }

        [HttpPut("UpdateReportState")]
        public async Task<IActionResult> UpdateReportState([FromBody] UpdateReportStatusCommand command)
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

        [HttpGet("GetSelectionList")]
        public async Task<IActionResult> GetSelectionList(CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(new GetExperienceSelectionListQuery(), cancellationToken);
                return Ok(res);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return Problem(ex.Message);
            }
        }

        [HttpPut("AssignWorkersToClientExperiences")]
        public async Task<IActionResult> AssignWorkersToClientExperiences([FromBody] AssignWorkersToClientExperiencesCommand command, CancellationToken cancellationToken)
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

        [HttpPost("UpsertAdditionalWork")]
        public async Task<IActionResult> UpsertAdditionalWork([FromBody] UpsertAdditionalWorkCommand command, CancellationToken cancellationToken)
        {
            try
            {
                command.IsSuperAdmin = User.IsInRole("SuperAdmin");
                var res = await _mediator.Send(command, cancellationToken);
                return Ok(res);
            }
            catch (NoAccessException)
            {
                return Forbid();
            }
            catch (NotFoundException ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return BadRequest(ex.Message);
            }
        }

        [HttpDelete("DeleteAdditionalWork")]
        public async Task<IActionResult> DeleteAdditionalWork([FromQuery] int experienceId, CancellationToken cancellationToken)
        {
            try
            {
                var command = new DeleteAdditionalWorkCommand
                {
                    ExperienceId = experienceId,
                    IsSuperAdmin = User.IsInRole("SuperAdmin")
                };
                await _mediator.Send(command, cancellationToken);
                return Ok();
            }
            catch (NoAccessException)
            {
                return Forbid();
            }
            catch (NotFoundException ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return BadRequest(ex.Message);
            }
        }
    }
}
