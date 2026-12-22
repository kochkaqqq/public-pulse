using Application.Exceptions;
using Application.Experiences.WorkAssessments;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace WebApi.Controllers;

[ApiController]
[Authorize(Roles = ManagementRoles)]
[Route("experiences/{experienceId:int}/work-assessment")]
public sealed class ExperienceWorkAssessmentsController(WorkAssessmentService service) : ControllerBase
{
    internal const string ManagementRoles = "Admin,Manager,SuperAdmin";

    [HttpGet]
    public async Task<IActionResult> Get(int experienceId, CancellationToken ct, bool includeArchive = false)
    {
        try
        {
            return Ok(await service.GetAsync(experienceId, includeArchive, ct));
        }
        catch (NotFoundException exception) { return NotFound(exception.Message); }
    }

    [HttpPut]
    public async Task<IActionResult> Put(int experienceId, WorkAssessmentInput input, CancellationToken ct)
    {
        try { return Ok(await service.SaveAsync(experienceId, input, ct)); }
        catch (NotFoundException exception) { return NotFound(exception.Message); }
        catch (WorkAssessmentValidationException exception) { return BadRequest(exception.Message); }
    }

    [HttpDelete]
    public async Task<IActionResult> Delete(int experienceId, CancellationToken ct)
    {
        try
        {
            await service.DeleteAsync(experienceId, ct);
            return NoContent();
        }
        catch (NotFoundException exception) { return NotFound(exception.Message); }
    }
}
