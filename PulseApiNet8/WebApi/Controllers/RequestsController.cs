using Application.Exceptions;
using Application.Requests.Commands.AddRequestFile;
using Application.Requests.Commands.CreateRequest;
using Application.Requests.Commands.CreateRequestWithExperience;
using Application.Requests.Commands.DeleteRequest;
using Application.Requests.Commands.RemoveRequestFile;
using Application.Requests.Commands.UpdateRequest;
using Application.Requests.Commands.UpdateRequestDocument;
using Application.Requests.Commands.RemoveRequestDocument;
using Application.Requests.Queries.GetDocument;
using Application.Requests.Queries.GetRequestDetails;
using Application.Requests.Queries.GetRequestDTOList;
using Application.Requests.Queries.GetRequestSelectionList;
using MediatR;
using Microsoft.AspNetCore.Mvc;
using WebApi.Models;
using WebApi.Services;
using Microsoft.AspNetCore.Authorization;

namespace WebApi.Controllers
{
    [ApiController]
    [Route("[controller]")]
    [Authorize]
    public class RequestsController : ControllerBase
    {
        private readonly IMediator _mediator;
        private readonly ILogger<RequestsController> _logger;
        private readonly IS3Service _s3Service;
        private readonly RequestExcelGeneratorService _excelGeneratorService;

        public RequestsController(IMediator mediator, ILogger<RequestsController> logger, IS3Service s3Service, RequestExcelGeneratorService excelGeneratorService)
        {
            _mediator = mediator;
            _logger = logger;
            _s3Service = s3Service;
            _excelGeneratorService = excelGeneratorService;
        }

        private int GetCurrentAdminId()
        {
            var val = User.FindFirst("adminId")?.Value;
            return int.TryParse(val, out var id) ? id : 0;
        }

        [HttpGet("GetClosingRequests")]
        public async Task<IActionResult> GetClosingRequests([FromQuery] int? managerId, CancellationToken cancellationToken)
        {
            try
            {
                var adminId = GetCurrentAdminId();
                var isSuperAdmin = User.IsInRole("SuperAdmin");
                var result = await _mediator.Send(new Application.Requests.Queries.GetClosingRequests.GetClosingRequestsQuery
                {
                    AdminId = adminId,
                    IsSuperAdmin = isSuperAdmin,
                    FilterManagerId = managerId
                }, cancellationToken);

                return Ok(result);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to get closing requests");
                return Problem(ex.Message);
            }
        }

        [HttpPost("GetList")]
        public async Task<IActionResult> GetRequestList([FromBody] GetRequestDTOListQuery request, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(request, cancellationToken);
                return Ok(res);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return Problem(ex.Message);
            }
        }

        [HttpGet("GetRequest")]
        public async Task<IActionResult> GetRequest([FromQuery] int id, CancellationToken cancellationToken, [FromQuery] bool includeArchive = false)
        {
            try
            {
                var res = await _mediator.Send(new GetRequestDetailsQuery() { RequestId = id, IncludeArchive = includeArchive }, cancellationToken);
                return Ok(res);
            }
            catch (NotFoundException ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }

        [HttpGet("GetSelectionList")]
        public async Task<IActionResult> GetSelectionList(CancellationToken cancellationToken)
        {
            var res = await _mediator.Send(new GetRequestSelectionListQuery());
            return Ok(res);
        }

        [HttpGet("~/documents/GetDocument")]
        public async Task<IActionResult> GetDocument([FromQuery] int documentId, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(new GetDocumentQuery() { DocumentId = documentId }, cancellationToken);
                return Ok(res);
            }
            catch (NotFoundException ex)
            {
                return NotFound(ex.Message);
            }
        }

        [HttpPost("AddRequest")]
        public async Task<IActionResult> AddRequest([FromBody] CreateRequestCommand command, CancellationToken cancellationToken)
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

        [HttpPost("AddRequestWithExperience")]
        public async Task<IActionResult> AddRequestWithExperience([FromBody] CreateRequestWithExperienceCommand command, CancellationToken cancellationToken)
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
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return BadRequest(ex.Message);
            }
        }

        [HttpPut("UpdateRequest")]
        public async Task<IActionResult> UpdateRequest([FromBody] UpdateRequestCommand command, CancellationToken cancellationToken)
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
            catch (InvalidOperationException ex)
            {
                _logger.LogWarning(ex.Message);
                return BadRequest(ex.Message);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return BadRequest(ex.Message);
            }
        }

        [HttpDelete("DeleteRequest")]
        public async Task<IActionResult> DeleteRequest([FromQuery] int id, CancellationToken cancellationToken)
        {
            try
            {
                await _mediator.Send(new DeleteRequestCommand() { Id = id }, cancellationToken);
                return Ok();
            }
            catch (NotFoundException ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }

        [HttpPost("UpdateRequestDocument")]
        public async Task<IActionResult> UpdateRequestDocument([FromBody] UpdateRequestDocumentCommand request, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(request, cancellationToken);
                return Ok(res);
            }
            catch (NotFoundException ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }

        [HttpPut("AddFile")]
        public async Task<IActionResult> AddRequestFile([FromBody] AddRequestFileCommand command, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(command);
                return Ok(res);
            }
            catch (NotFoundException ex)
            {
                return NotFound(ex.Message);
            }
        }

        [HttpPut("RemoveFile")]
        public async Task<IActionResult> RemoveRequestFile([FromBody] RemoveRequestFileCommand command, CancellationToken cancellationToken)
        {
            try
            {
                var requestFull = await _mediator.Send(new GetRequestDetailsQuery { RequestId = command.RequestId }, cancellationToken);
                var files = command.IsAttachment ? requestFull.Attachments : requestFull.Files;
                var doc = files?.FirstOrDefault(f => f.DocumentId == command.DocumentId)
                    ?? throw new NotFoundException(nameof(Domain.Document), command.DocumentId.ToString());
                if (doc != null && !string.IsNullOrEmpty(doc.FileLink))
                {
                    try { await _s3Service.DeleteFileAsync(doc.FileLink); } catch { }
                }
                var res = await _mediator.Send(command, cancellationToken);
                return Ok(res);
            }
            catch (NotFoundException ex)
            {
                return NotFound(ex.Message);
            }
        }

        [HttpPut("RemoveDocument")]
        public async Task<IActionResult> RemoveRequestDocument([FromQuery] int requestId, CancellationToken cancellationToken)
        {
            try
            {
                var requestFull = await _mediator.Send(new GetRequestDetailsQuery { RequestId = requestId }, cancellationToken);
                if (requestFull?.Document != null && !string.IsNullOrEmpty(requestFull.Document.FileLink))
                {
                    try { await _s3Service.DeleteFileAsync(requestFull.Document.FileLink); } catch { }
                }
                var res = await _mediator.Send(new RemoveRequestDocumentCommand() { RequestId = requestId }, cancellationToken);
                return Ok(res);
            }
            catch (NotFoundException ex)
            {
                return NotFound(ex.Message);
            }
        }

        [HttpPost("UploadFile")]
        [RequestSizeLimit(100 * 1024 * 1024)]
        public async Task<IActionResult> UploadFile(CancellationToken cancellationToken)
        {
            try
            {
                var requestIdStr = Request.Form["requestId"];
                if (!int.TryParse(requestIdStr, out var requestId))
                    return BadRequest(new { Error = "Invalid requestId" });

                var isDocumentStr = Request.Form["isDocument"].FirstOrDefault();
                var isDocument = isDocumentStr?.Equals("true", StringComparison.OrdinalIgnoreCase) == true;
                var isAttachment = Request.Form["isAttachment"].FirstOrDefault()
                    ?.Equals("true", StringComparison.OrdinalIgnoreCase) == true;
                if (isDocument && isAttachment)
                    return BadRequest(new { Error = "A file cannot be both a document and an attachment" });

                var file = Request.Form.Files.FirstOrDefault();
                if (file == null)
                    return BadRequest(new { Error = "No file provided" });

                using var stream = file.OpenReadStream();
                var s3Key = await _s3Service.UploadFileAsync(stream, file.FileName);

                var title = Path.GetFileNameWithoutExtension(file.FileName);
                var extension = Path.GetExtension(file.FileName)?.TrimStart('.') ?? "";

                if (isDocument)
                {
                    var updated = await _mediator.Send(new UpdateRequestDocumentCommand
                    {
                        RequestId = requestId,
                        Title = title,
                        Extension = extension,
                        FileLink = s3Key
                    }, cancellationToken);
                    return Ok(updated);
                }
                else
                {
                    await _mediator.Send(new AddRequestFileCommand
                    {
                        RequestId = requestId,
                        IsAttachment = isAttachment,
                        Title = title,
                        Extension = extension,
                        FileLink = s3Key
                    }, cancellationToken);

                    var updated = await _mediator.Send(new GetRequestDetailsQuery { RequestId = requestId }, cancellationToken);
                    return Ok(updated);
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to upload file");
                return Problem(ex.Message);
            }
        }

        [HttpGet("GetPresignedDownloadUrl/{documentId}")]
        public async Task<IActionResult> GetPresignedDownloadUrl([FromRoute] int documentId, CancellationToken cancellationToken)
        {
            try
            {
                var doc = await _mediator.Send(new GetDocumentQuery { DocumentId = documentId }, cancellationToken);
                if (doc == null || string.IsNullOrEmpty(doc.FileLink))
                    return NotFound("Document not found or has no file");

                var downloadUrl = await _s3Service.GeneratePresignedDownloadUrl(doc.FileLink);
                return Ok(new PresignedDownloadUrlResponse { DownloadUrl = downloadUrl });
            }
            catch (NotFoundException ex)
            {
                return NotFound(ex.Message);
            }
        }

        [HttpGet("GenerateExcelReport/{requestId}")]
        public async Task<IActionResult> GenerateExcelReport([FromRoute] int requestId, CancellationToken cancellationToken)
        {
            try
            {
                var fileBytes = await _excelGeneratorService.GenerateExcelByRequestAsync(requestId, cancellationToken);
                return File(
                    fileBytes,
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    $"Отчет_Заявка_{requestId}.xlsx"
                );
            }
            catch (InvalidOperationException ex)
            {
                _logger.LogWarning(ex.Message);
                return NotFound(ex.Message);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to generate excel report for request {RequestId}", requestId);
                return Problem(ex.Message);
            }
        }
    }
}
