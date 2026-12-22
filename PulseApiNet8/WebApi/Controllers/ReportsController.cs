using Application.Exceptions;
using Application.Interfaces;
using Domain;
using Domain.enums;
using Application.Reports.Commands.CreateReport;
using Application.Reports.Commands.CreateReportWithLocation;
using Application.Reports.Commands.DeleteReport;
using Application.Reports.Commands.UpdateManagerComment;
using Application.Reports.Commands.UpdateReport;
using Application.Reports.Queries.GetReportByExperience;
using Application.Reports.Queries.GetReportDetails;
using Application.Reports.Queries.GetReportList;
using Application.Reports.Queries.GetReportListByClientFilter;
using Application.WorkerReportInfo.Commands.AddWorkerReportInfo;
using Application.WorkerReportInfo.Commands.FillWorkerReportInfo;
using ClosedXML.Excel;
using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Wordprocessing;
using MediatR;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.EntityFrameworkCore;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using WebApi.Models;
using WebApi.Services;
using Microsoft.AspNetCore.Authorization;
using Application.Models.Email;

namespace WebApi.Controllers
{
    [ApiController]
    [Route("[controller]")]
    [Authorize]
    public class ReportsController : ControllerBase
    {
        private readonly IMediator _mediator;
        private readonly ILogger<ReportsController> _logger;
        private readonly IDbContext _dbContext;
        private readonly IWebHostEnvironment _env;
        private readonly IS3Service _s3Service;
        private readonly ActGeneratorService _actGeneratorService;
        private readonly IEmailService _emailService;

        public ReportsController(IMediator mediator, ILogger<ReportsController> logger, IDbContext dbContext, IWebHostEnvironment env, IS3Service s3Service, ActGeneratorService actGeneratorService, IEmailService emailService)
        {
            _mediator = mediator;
            _logger = logger;
            _dbContext = dbContext;
            _env = env;
            _s3Service = s3Service;
            _actGeneratorService = actGeneratorService;
            _emailService = emailService;
        }

        private int GetCurrentAdminId()
        {
            var val = User.FindFirst("adminId")?.Value;
            return int.TryParse(val, out var id) ? id : 0;
        }

        [HttpPost("GetList")]
        public async Task<IActionResult> GetReportList([FromQuery] int? id, CancellationToken cancellationToken)
        {
            try
            {
                var query = new GetReportListQuery();
                if (id != null)
                    query.WorkerId = id.Value;
                var res = await _mediator.Send(query, cancellationToken);
                return Ok(res);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }

        [HttpGet("GetReport")]
        public async Task<IActionResult> GetReport([FromQuery] int id, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(new GetReportQuery() { Id = id }, cancellationToken);
                return Ok(res);
            }
            catch (NotFoundException ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }

        [HttpGet("GetReportByExperience")]
        public async Task<IActionResult> GetReportByExperience([FromQuery] int experienceId, CancellationToken cancellationToken, [FromQuery] bool includeArchive = false)
        {
            try
            {
                var res = await _mediator.Send(new GetReportByExperienceQuery() { ExperienceId = experienceId, IncludeArchive = includeArchive }, cancellationToken);
                return Ok(res);
            }
            catch (NotFoundException ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }

        [HttpPost("GetReportDTOListByClientFilter")]
        public async Task<IActionResult> GetReportDTOListByClientFilter([FromBody] GetReportListByClientFilterQuery query, CancellationToken cancellationToken)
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

        [HttpPost("AddReport")]
        public async Task<IActionResult> AddReport([FromBody] CreateReportCommand command, CancellationToken cancellationToken)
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

        [HttpPut("UpdateReport")]
        public async Task<IActionResult> UpdateReport([FromBody] UpdateReportCommand request)
        {
            try
            {
                request.IsWorker = User.IsInRole("Worker");
                var res = await _mediator.Send(request);

                foreach (var s3Key in request.OutRemovedS3Keys)
                {
                    if (string.IsNullOrEmpty(s3Key))
                        continue;
                    try
                    {
                        await _s3Service.DeleteFileAsync(s3Key);
                    }
                    catch (Exception ex)
                    {
                        _logger.LogError(ex, "Failed to delete S3 object {S3Key}", s3Key);
                    }
                }

                return Ok(res);
            }
            catch (NoAccessException ex)
            {
                _logger.LogWarning(ex, "Access denied updating report for experience {ExperienceId}", request.ExperienceId);
                return StatusCode(StatusCodes.Status403Forbidden, new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "UpdateReport failed for experience {ExperienceId}", request.ExperienceId);
                return BadRequest(ex.Message);
            }
        }

        [HttpPost("UploadMedia")]
        [RequestSizeLimit(300L * 1024 * 1024)]
        public async Task<IActionResult> UploadMedia(CancellationToken cancellationToken)
        {
            try
            {
                const long maxFileSize = 300L * 1024 * 1024;

                var file = Request.Form.Files.FirstOrDefault();
                if (file == null)
                    return BadRequest(new { Error = "No file provided" });

                if (file.Length > maxFileSize)
                {
                    return BadRequest(new
                    {
                        ErrorCode = "FILE_TOO_LARGE",
                        Message = $"Файл превышает максимальный размер {maxFileSize / (1024 * 1024)} МБ",
                        MaxAllowedSize = maxFileSize,
                        ActualSize = file.Length
                    });
                }

                using var stream = file.OpenReadStream();
                var s3Key = await _s3Service.UploadFileAsync(stream, file.FileName);

                return Ok(new
                {
                    name = s3Key,
                    description = Path.GetFileNameWithoutExtension(file.FileName),
                    mimeType = string.IsNullOrEmpty(file.ContentType) ? GetMimeType(file.FileName) : file.ContentType,
                    fileLink = s3Key,
                    size = file.Length
                });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to upload media file");
                return Problem(ex.Message);
            }
        }

        [HttpDelete("DeleteReport")]
        public async Task<IActionResult> DeleteReport([FromQuery] int id, CancellationToken cancellationToken)
        {
            try
            {
                await _mediator.Send(new DeleteReportCommand() { Id = id }, cancellationToken);
                return Ok();
            }
            catch (NotFoundException ex)
            {
                _logger.LogError(ex.Message);
                return NotFound(ex.Message);
            }
        }

        [HttpPost("saveFile")]
        [RequestSizeLimit(300L * 1024 * 1024)]
        public async Task<IActionResult> SaveFile([FromServices] IWebHostEnvironment environment)
        {
            const long maxFileSize = 300L * 1024 * 1024;

            var file = Request.Form.Files[0];

            if (file.Length > maxFileSize)
            {
                return BadRequest(new
                {
                    ErrorCode = "FILE_TOO_LARGE",
                    Message = $"Файл превышает максимальный размер {maxFileSize / (1024 * 1024)} МБ",
                    MaxAllowedSize = maxFileSize,
                    ActualSize = file.Length
                });
            }

            var uploadsFolder = Path.Combine(environment.ContentRootPath, "Uploads");
            Directory.CreateDirectory(uploadsFolder);

            var newName = Guid.NewGuid().ToString();
            var originalFileName = file.FileName;
            var fileExtension = Path.GetExtension(originalFileName);
            var newFileName = $"{newName}{fileExtension}";
            var filePath = Path.Combine(uploadsFolder, newFileName);

            using (var stream = new FileStream(filePath, FileMode.Create))
            {
                await file.CopyToAsync(stream);
            }

            return Ok(new
            {
                FileName = newName,
                Size = file.Length,
                SavedPath = filePath
            });
        }

        [HttpGet("GetMedia")]
        public IActionResult GetMedia([FromQuery] string fileId)
        {
            var uploadsFolder = Path.Combine(Directory.GetCurrentDirectory(), "Uploads");
            var files = Directory.GetFiles(uploadsFolder, $"{fileId}.*");

            if (files.Length == 0)
            {
                return NotFound(new { Error = "File not found" });
            }

            var filePath = files[0];
            var fileName = Path.GetFileName(filePath);
            var mimeType = GetMimeType(filePath);
            var fileExtension = Path.GetExtension(filePath).TrimStart('.');

            Response.Headers.Append("X-File-Type", fileExtension);
            Response.Headers.Append("X-Content-Type", mimeType);
            Response.Headers.Append("X-File-Name", fileName);
            Response.Headers.Append("Cache-Control", "no-cache, no-store, must-revalidate");

            return File(
                System.IO.File.OpenRead(filePath),
                mimeType,
                fileName
            );
        }

        [HttpGet("GetMediaPresignedDownloadUrl")]
        public async Task<IActionResult> GetMediaPresignedDownloadUrl([FromQuery] string fileName)
        {
            try
            {
                var mediaFile = await _dbContext.Reports
                    .SelectMany(r => r.MediaFiles)
                    .FirstOrDefaultAsync(m => m.Name == fileName || m.FileLink == fileName);

                if (mediaFile == null)
                    return NotFound(new { Error = "Media file not found" });

                var key = string.IsNullOrEmpty(mediaFile.FileLink) ? mediaFile.Name : mediaFile.FileLink;
                var downloadUrl = await _s3Service.GeneratePresignedDownloadUrl(key);
                return Ok(new PresignedDownloadUrlResponse { DownloadUrl = downloadUrl });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to generate presigned download URL for media {FileName}", fileName);
                return Problem(ex.Message);
            }
        }

        [HttpGet("DownloadMediaFile")]
        public async Task<IActionResult> DownloadMediaFile([FromQuery] string fileName)
        {
            try
            {
                var mediaFile = await _dbContext.Reports
                    .SelectMany(r => r.MediaFiles)
                    .FirstOrDefaultAsync(m => m.Name == fileName || m.FileLink == fileName);

                var key = mediaFile != null && !string.IsNullOrEmpty(mediaFile.FileLink)
                    ? mediaFile.FileLink
                    : fileName;

                var bytes = await _s3Service.DownloadFileAsync(key);
                var contentType = mediaFile != null && !string.IsNullOrEmpty(mediaFile.MimeType)
                    ? mediaFile.MimeType
                    : GetMimeType(key);

                var downloadName = mediaFile != null && !string.IsNullOrEmpty(mediaFile.Description)
                    ? mediaFile.Description
                    : Path.GetFileName(key);

                if (!Path.HasExtension(downloadName) && Path.HasExtension(key))
                {
                    downloadName += Path.GetExtension(key);
                }

                return File(bytes, contentType, downloadName);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to download media file {FileName}", fileName);
                return Problem(ex.Message);
            }
        }

        [HttpPost("CreateReportWithLocation")]
        public async Task<IActionResult> CreateReportWithLocation([FromBody] CreateReportWithLocationCommand command, CancellationToken cancellationToken)
        {
            try
            {
                var res = await _mediator.Send(command);
                return Ok(res);
            }
            catch
            {
                return Problem();
            }
        }

        [HttpPost("AddWorkerReportInfo")]
        [WorkerShiftExceptionFilter]
        public async Task<IActionResult> AddWorkerReportInfo([FromBody] AddWorkerReportInfoCommand command, CancellationToken cancellationToken)
        {
            await _mediator.Send(command, cancellationToken);
            return Ok();
        }

        [HttpPost("FillWorkerReportInfo")]
        [WorkerShiftExceptionFilter]
        public async Task<IActionResult> FillWorkerReportInfo([FromBody] FillWorkerReportInfoCommand command, CancellationToken cancellationToken)
        {
            await _mediator.Send(command, cancellationToken);
            return Ok();
        }

        [HttpPost("UpdateManagerComment")]
        public async Task<IActionResult> UpdateManagerComment([FromBody] UpdateManagerCommentCommand command)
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
                return Problem();
            }
        }

        [HttpGet("Export/{reportId}")]
        public async Task<IActionResult> ExportReport(int reportId, [FromQuery] string format, CancellationToken cancellationToken)
        {
            try
            {
                var report = await _dbContext.Reports
                    .Include(r => r.Worker)
                    .Include(r => r.Experience).ThenInclude(e => e.Request).ThenInclude(req => req.Client)
                    .Include(r => r.Experience).ThenInclude(e => e.Workers)
                    .Include(r => r.Experience).ThenInclude(e => e.CheckList).ThenInclude(cl => cl.Items)
                    .Include(r => r.MediaFiles)
                    .Include(r => r.WorkerReportInfos).ThenInclude(wri => wri.Worker)
                    .Include(r => r.ReportReview)
                    .FirstOrDefaultAsync(r => r.ReportId == reportId, cancellationToken);

                if (report == null)
                    return NotFound("Report not found");

                var uploadsFolder = Path.Combine(_env.ContentRootPath, "Uploads");

                switch (format.ToLower())
                {
                    case "pdf":
                        var pdfBytes = GeneratePdf(report, uploadsFolder);
                        return File(pdfBytes, "application/pdf", $"report-{reportId}.pdf");

                    case "doc":
                        var docBytes = GenerateDocx(report, uploadsFolder);
                        return File(docBytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", $"report-{reportId}.docx");

                    case "xlsx":
                        var xlsxBytes = GenerateXlsx(report, uploadsFolder);
                        return File(xlsxBytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", $"report-{reportId}.xlsx");

                    default:
                        return BadRequest("Unsupported format. Use pdf, doc, or xlsx.");
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Export failed for report {ReportId} format {Format}", reportId, format);
                return StatusCode(500, new { error = ex.Message, stackTrace = ex.StackTrace });
            }
        }

        [HttpGet("GenerateAct/{reportId}")]
        public async Task<IActionResult> GenerateAct(int reportId, CancellationToken cancellationToken)
        {
            try
            {
                var actBytes = await _actGeneratorService.GenerateAct(reportId, cancellationToken);
                return File(actBytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", $"act-{reportId}.docx");
            }
            catch (FileNotFoundException ex)
            {
                return NotFound(new { error = ex.Message });
            }
            catch (InvalidOperationException ex)
            {
                return NotFound(new { error = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "GenerateAct failed for report {ReportId}", reportId);
                return StatusCode(500, new { error = ex.Message });
            }
        }

        [HttpGet("GenerateActByExperience/{experienceId}")]
        public async Task<IActionResult> GenerateActByExperience(int experienceId, CancellationToken cancellationToken)
        {
            try
            {
                var actBytes = await _actGeneratorService.GenerateActByExperience(experienceId, cancellationToken);
                return File(actBytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", $"act-{experienceId}.docx");
            }
            catch (FileNotFoundException ex)
            {
                return NotFound(new { error = ex.Message });
            }
            catch (InvalidOperationException ex)
            {
                return NotFound(new { error = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "GenerateActByExperience failed for experience {ExperienceId}", experienceId);
                return StatusCode(500, new { error = ex.Message });
            }
        }

        [HttpPost("SendActToClient/{experienceId}")]
        public async Task<IActionResult> SendActToClient(int experienceId, CancellationToken cancellationToken)
        {
            try
            {
                var experience = await _dbContext.Experiences
                    .Include(e => e.Request).ThenInclude(req => req.Client)
                    .FirstOrDefaultAsync(e => e.ExperienceId == experienceId, cancellationToken);

                if (experience == null)
                    return NotFound(new { message = $"Выезд #{experienceId} не найден" });

                var client = experience.Request?.Client;
                if (client == null)
                    return BadRequest(new { message = "У выезда не найден клиент" });

                var clientEmail = client.EMail?.Trim();
                if (string.IsNullOrWhiteSpace(clientEmail))
                    return BadRequest(new { message = $"У клиента \"{client.Name}\" не указан email" });

                var actBytes = await _actGeneratorService.GenerateActByExperience(experienceId, cancellationToken);
                var fileName = $"Акт_выезда_{experienceId}_{experience.Date:dd.MM.yyyy}.docx";

                var contactName = !string.IsNullOrWhiteSpace(client.Contact) ? client.Contact.Trim() : client.Name;
                var subject = $"Акт выполненных работ по выезду №{experienceId} ({experience.Date:dd.MM.yyyy})";
                var body = $@"
                     <p>Это письмо сформировано автоматически службой уведомлений сервисной службой  ООО ""АльфаОмега"". Отвечать на него не нужно.</p>
                    <br/>
                    <p>Здравствуйте, {contactName}!</p>
                    <p>Во вложении направляем акт выполненных работ по выезду №{experienceId} от {experience.Date:dd.MM.yyyy}. Объект: {client.Name}.</p>
                    <br/>
                    <p>С уважением,<br/>
                    Сервисная служба<br/>
                    ООО «АльфаОмега»</p>
                    <div>
                        <img src=""cid:company_signature"" alt=""ООО «АльфаОмега»"" style=""max-width: 480px; height: auto; display: block; margin-top: 10px;"" />
                    </div>";

                var emailMessage = new EmailMessage(clientEmail, subject, body, actBytes, fileName, isHtml: true);

                var signaturePath = Path.Combine(_env.ContentRootPath, "email_signature.png");
                if (System.IO.File.Exists(signaturePath))
                {
                    var signatureBytes = await System.IO.File.ReadAllBytesAsync(signaturePath, cancellationToken);
                    emailMessage.LinkedResources.Add(new EmailLinkedResource
                    {
                        ContentId = "company_signature",
                        FileName = "email_signature.png",
                        Content = signatureBytes,
                        ContentType = "image/png"
                    });
                }

                await _emailService.SendEmailAsync(emailMessage, cancellationToken);

                var adminId = GetCurrentAdminId();
                Manager? manager = null;
                if (adminId > 0)
                {
                    manager = await _dbContext.Managers.FirstOrDefaultAsync(m => m.AdminId == adminId, cancellationToken)
                        ?? await _dbContext.Managers.FirstOrDefaultAsync(m => m.ManagerId == adminId, cancellationToken);
                }

                var emailLog = new ExperienceEmailLog
                {
                    ExperienceId = experience.ExperienceId,
                    SentAt = DateTime.Now,
                    ManagerId = manager?.ManagerId,
                    RecipientEmail = clientEmail,
                    RecipientName = contactName
                };

                _dbContext.ExperienceEmailLogs.Add(emailLog);
                await _dbContext.SaveChangesAsync(cancellationToken);

                return Ok(new { message = $"Акт успешно отправлен на {clientEmail}" });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to send act by email for experience {ExperienceId}", experienceId);
                return StatusCode(500, new { message = $"Ошибка при отправке письма: {ex.Message}" });
            }
        }

        [HttpPost("UpsertReportReview")]
        public async Task<IActionResult> UpsertReportReview([FromBody] Application.ReportReviews.Commands.UpsertReportReview.UpsertReportReviewCommand command)
        {
            try
            {
                await _mediator.Send(command);
                return Ok();
            }
            catch (NotFoundException ex)
            {
                return NotFound(ex.Message);
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(ex.Message);
            }
            catch (Exception ex)
            {
                return Problem(ex.Message);
            }
        }

        private static string GetMimeType(string filePath)
        {
            var provider = new FileExtensionContentTypeProvider();
            if (!provider.TryGetContentType(filePath, out var contentType))
            {
                contentType = "application/octet-stream";
            }
            return contentType;
        }

        private byte[] GeneratePdf(Report report, string uploadsFolder)
        {
            return QuestPDF.Fluent.Document.Create(container =>
            {
                container.Page(page =>
                {
                    page.Size(QuestPDF.Helpers.PageSizes.A4);
                    page.Margin(40);
                    page.DefaultTextStyle(x => x.FontSize(11));

                    page.Header().Text($"Отчёт #{report.ReportId}").Bold().FontSize(18).AlignLeft();

                    page.Content().Column(col =>
                    {
                        var exp = report.Experience;

                        col.Item().PaddingTop(16).Table(t =>
                        {
                            t.ColumnsDefinition(c =>
                            {
                                c.RelativeColumn(2);
                                c.RelativeColumn(3);
                            });

                            AddRow(t, "Клиент", exp.Request?.Client?.Name ?? "-");
                            AddRow(t, "Адрес/заявка", exp.Request?.ReasonRequest ?? "-");
                            AddRow(t, "Дата выезда", exp.Date.ToString("dd.MM.yyyy"));
                            AddRow(t, "Время", $"{exp.TimeStart?.ToString("HH:mm") ?? "-"} – {exp.TimeEnd?.ToString("HH:mm") ?? "-"}");
                            AddRow(t, "Сотрудники", string.Join(", ", exp.Workers.Select(w => w.Name)));
                        });

                        col.Item().PaddingTop(16).Text("Отчёт").Bold().FontSize(14);

                        col.Item().PaddingTop(8).Table(t =>
                        {
                            t.ColumnsDefinition(c =>
                            {
                                c.RelativeColumn(2);
                                c.RelativeColumn(3);
                            });

                            AddRow(t, "Выполненная работа", report.DoneWork);
                            AddRow(t, "Использованные материалы", report.UsedMaterials);
                            AddRow(t, "Работа выполнена", report.IsWorkDone ? "Да" : "Нет");
                            AddRow(t, "Остаток работы", report.RemainWork);
                            AddRow(t, "Рабочее место чисто", report.IsWorkplaceClean ? "Да" : "Нет");
                            AddRow(t, "Работа принята", report.IsWorkAccept ? "Да" : "Нет");
                            AddRow(t, "Комментарий менеджера", report.ManagerComment ?? "-");

                            if (report.StartTime.HasValue || report.EndTime.HasValue)
                            {
                                AddRow(t, "Начало", report.StartTime?.ToString("HH:mm") ?? "-");
                                AddRow(t, "Окончание", report.EndTime?.ToString("HH:mm") ?? "-");
                            }
                        });

                        if (report.MediaFiles.Count > 0)
                        {
                            col.Item().PaddingTop(16).Text("Прикреплённые файлы").Bold().FontSize(14);
                            col.Item().Table(t =>
                            {
                                t.ColumnsDefinition(c => c.RelativeColumn());
                                foreach (var mf in report.MediaFiles)
                                {
                                    var text = !string.IsNullOrWhiteSpace(mf.Description)
                                        ? $"- {mf.Name} ({mf.MimeType}) — {mf.Description.Trim()}"
                                        : $"- {mf.Name} ({mf.MimeType})";
                                    t.Cell().Text(text);
                                }
                            });
                        }

                        if (report.Experience?.CheckList?.Items?.Count > 0)
                        {
                            var checkList = report.Experience.CheckList;
                            col.Item().PaddingTop(16).Text("Чек-лист").Bold().FontSize(14);

                            int eqCount = checkList.EquipmentWorkedCount;
                            if (checkList.EquipmentNames != null && checkList.EquipmentNames.Count > eqCount)
                                eqCount = checkList.EquipmentNames.Count;

                            var headers = new List<string> { "Параметр", "Значение", "Примечание" };
                            for (int i = 0; i < eqCount; i++)
                            {
                                string name = (checkList.EquipmentNames != null && i < checkList.EquipmentNames.Count && !string.IsNullOrWhiteSpace(checkList.EquipmentNames[i]))
                                    ? checkList.EquipmentNames[i]
                                    : $"Оборудование {i + 1}";
                                headers.Add(name);
                            }

                            col.Item().PaddingTop(8).Table(t =>
                            {
                                t.ColumnsDefinition(c =>
                                {
                                    c.RelativeColumn(3);
                                    c.RelativeColumn(2);
                                    c.RelativeColumn(2);
                                    for (int i = 0; i < eqCount; i++)
                                    {
                                        c.RelativeColumn(2);
                                    }
                                });

                                foreach (var header in headers)
                                {
                                    t.Cell().Background(Colors.Grey.Lighten3)
                                        .Border(0.5f).BorderColor(Colors.Grey.Lighten1)
                                        .Padding(4)
                                        .Text(header).Bold().FontSize(9);
                                }

                                foreach (var item in checkList.Items)
                                {
                                    t.Cell().Border(0.5f).BorderColor(Colors.Grey.Lighten2)
                                        .Padding(4).Text(item.Name).FontSize(9);

                                    t.Cell().Border(0.5f).BorderColor(Colors.Grey.Lighten2)
                                        .Padding(4).Text(FormatCheckListValue(item.ValueType, item.Value)).FontSize(9);

                                    t.Cell().Border(0.5f).BorderColor(Colors.Grey.Lighten2)
                                        .Padding(4).Text(string.IsNullOrWhiteSpace(item.Notes) ? "—" : item.Notes).FontSize(9);

                                    for (int eqIdx = 0; eqIdx < eqCount; eqIdx++)
                                    {
                                        string? eqVal = (item.EquipmentValues != null && eqIdx < item.EquipmentValues.Count)
                                            ? item.EquipmentValues[eqIdx]
                                            : null;
                                        t.Cell().Border(0.5f).BorderColor(Colors.Grey.Lighten2)
                                            .Padding(4).Text(FormatCheckListValue(item.ValueType, eqVal)).FontSize(9);
                                    }
                                }
                            });
                        }

                        if (report.ReportReview != null)
                        {
                            var rv = report.ReportReview;
                            col.Item().PaddingTop(16).Text("Оценка").Bold().FontSize(14);
                            col.Item().PaddingTop(8).Table(t =>
                            {
                                t.ColumnsDefinition(c =>
                                {
                                    c.RelativeColumn(2);
                                    c.RelativeColumn(3);
                                });
                                AddRow(t, "Статус", rv.Status == ReportReviewStatus.Approved ? "Принят" : "Доработка");
                                AddRow(t, "Комментарий", rv.Comment);
                            });
                        }

                        col.Item().PaddingTop(16).Text($"Дата формирования: {DateTime.Now:dd.MM.yyyy HH:mm}").FontSize(9).FontColor(Colors.Grey.Medium);
                    });
                });
            }).GeneratePdf();
        }

        private static void AddRow(TableDescriptor table, string label, string value)
        {
            table.Cell().Text(label).Bold().FontSize(10).FontColor(Colors.Grey.Darken1);
            table.Cell().Text(value).FontSize(10);
        }

        private byte[] GenerateDocx(Report report, string uploadsFolder)
        {
            using var ms = new MemoryStream();
            using var doc = WordprocessingDocument.Create(ms, WordprocessingDocumentType.Document, autoSave: true);
            var mainPart = doc.AddMainDocumentPart();
            mainPart.Document = new DocumentFormat.OpenXml.Wordprocessing.Document();
            var body = mainPart.Document.AppendChild(new Body());

            var sectionProps = new SectionProperties(
                new DocumentFormat.OpenXml.Wordprocessing.PageSize { Width = 11906U, Height = 16838U },
                new PageMargin { Top = 1134, Bottom = 1134, Left = 1134, Right = 1134 }
            );
            body.AppendChild(sectionProps);

            AddDocxParagraph(body, $"Отчёт #{report.ReportId}", true, 28);
            AddDocxParagraph(body, "", false, 11);

            var exp = report.Experience;
            AddDocxInfoLine(body, "Клиент", exp.Request?.Client?.Name ?? "-");
            AddDocxInfoLine(body, "Адрес/заявка", exp.Request?.ReasonRequest ?? "-");
            AddDocxInfoLine(body, "Дата выезда", exp.Date.ToString("dd.MM.yyyy"));
            AddDocxInfoLine(body, "Время", $"{exp.TimeStart?.ToString("HH:mm") ?? "-"} – {exp.TimeEnd?.ToString("HH:mm") ?? "-"}");
            AddDocxInfoLine(body, "Сотрудники", string.Join(", ", exp.Workers.Select(w => w.Name)));

            AddDocxParagraph(body, "", false, 11);
            AddDocxParagraph(body, "Отчёт", true, 22);

            AddDocxInfoLine(body, "Выполненная работа", report.DoneWork);
            AddDocxInfoLine(body, "Использованные материалы", report.UsedMaterials);
            AddDocxInfoLine(body, "Работа выполнена", report.IsWorkDone ? "Да" : "Нет");
            AddDocxInfoLine(body, "Остаток работы", report.RemainWork);
            AddDocxInfoLine(body, "Рабочее место чисто", report.IsWorkplaceClean ? "Да" : "Нет");
            AddDocxInfoLine(body, "Работа принята", report.IsWorkAccept ? "Да" : "Нет");
            AddDocxInfoLine(body, "Комментарий менеджера", report.ManagerComment ?? "-");

            if (report.StartTime.HasValue || report.EndTime.HasValue)
            {
                AddDocxInfoLine(body, "Начало", report.StartTime?.ToString("HH:mm") ?? "-");
                AddDocxInfoLine(body, "Окончание", report.EndTime?.ToString("HH:mm") ?? "-");
            }

            if (report.MediaFiles.Count > 0)
            {
                AddDocxParagraph(body, "", false, 11);
                AddDocxParagraph(body, "Прикреплённые файлы", true, 22);
                foreach (var mf in report.MediaFiles)
                {
                    var text = !string.IsNullOrWhiteSpace(mf.Description)
                        ? $"- {mf.Name} ({mf.MimeType}) — {mf.Description.Trim()}"
                        : $"- {mf.Name} ({mf.MimeType})";
                    AddDocxParagraph(body, text, false, 11);
                }
            }

            if (report.Experience?.CheckList?.Items?.Count > 0)
            {
                var checkList = report.Experience.CheckList;
                AddDocxParagraph(body, "", false, 11);
                AddDocxParagraph(body, "Чек-лист", true, 22);

                var table = CreateOpenXmlCheckListTable(checkList);
                body.AppendChild(table);
            }

            if (report.ReportReview != null)
            {
                var rv = report.ReportReview;
                AddDocxParagraph(body, "", false, 11);
                AddDocxParagraph(body, "Оценка", true, 22);
                AddDocxInfoLine(body, "Статус", rv.Status == ReportReviewStatus.Approved ? "Принят" : "Доработка");
                AddDocxInfoLine(body, "Комментарий", rv.Comment);
            }

            AddDocxParagraph(body, "", false, 11);
            AddDocxParagraph(body, $"Дата формирования: {DateTime.Now:dd.MM.yyyy HH:mm}", false, 10);

            doc.Save();
            return ms.ToArray();
        }

        private static void AddDocxParagraph(Body body, string text, bool bold, int fontSize)
        {
            var runProps = new RunProperties();
            if (bold)
                runProps.AppendChild(new Bold());
            runProps.AppendChild(new FontSize { Val = $"{fontSize * 2}" });

            body.AppendChild(new Paragraph(
                new Run(runProps, new Text(text) { Space = SpaceProcessingModeValues.Preserve })
            ));
        }

        private static void AddDocxInfoLine(Body body, string label, string value)
        {
            var labelProps = new RunProperties();
            labelProps.AppendChild(new Bold());
            labelProps.AppendChild(new FontSize { Val = "22" });

            var valueProps = new RunProperties();
            valueProps.AppendChild(new FontSize { Val = "22" });

            body.AppendChild(new Paragraph(
                new Run(labelProps, new Text(label + ": ") { Space = SpaceProcessingModeValues.Preserve }),
                new Run(valueProps, new Text(value) { Space = SpaceProcessingModeValues.Preserve })
            ));
        }

        private byte[] GenerateXlsx(Report report, string uploadsFolder)
        {
            using var workbook = new XLWorkbook();
            var ws = workbook.AddWorksheet("Отчёт");

            ws.Cell("A1").Value = $"Отчёт #{report.ReportId}";
            ws.Cell("A1").Style.Font.Bold = true;
            ws.Cell("A1").Style.Font.FontSize = 16;

            var exp = report.Experience;

            int row = 3;
            AddXlsxRow(ws, row++, "Клиент", exp.Request?.Client?.Name ?? "-");
            AddXlsxRow(ws, row++, "Адрес/заявка", exp.Request?.ReasonRequest ?? "-");
            AddXlsxRow(ws, row++, "Дата выезда", exp.Date.ToString("dd.MM.yyyy"));
            AddXlsxRow(ws, row++, "Время", $"{exp.TimeStart?.ToString("HH:mm") ?? "-"} – {exp.TimeEnd?.ToString("HH:mm") ?? "-"}");
            AddXlsxRow(ws, row++, "Сотрудники", string.Join(", ", exp.Workers.Select(w => w.Name)));

            row++;
            ws.Cell(row, 1).Value = "Отчёт";
            ws.Cell(row, 1).Style.Font.Bold = true;
            ws.Cell(row, 1).Style.Font.FontSize = 14;
            row++;

            AddXlsxRow(ws, row++, "Выполненная работа", report.DoneWork);
            AddXlsxRow(ws, row++, "Использованные материалы", report.UsedMaterials);
            AddXlsxRow(ws, row++, "Работа выполнена", report.IsWorkDone ? "Да" : "Нет");
            AddXlsxRow(ws, row++, "Остаток работы", report.RemainWork);
            AddXlsxRow(ws, row++, "Рабочее место чисто", report.IsWorkplaceClean ? "Да" : "Нет");
            AddXlsxRow(ws, row++, "Работа принята", report.IsWorkAccept ? "Да" : "Нет");
            AddXlsxRow(ws, row++, "Комментарий менеджера", report.ManagerComment ?? "-");

            if (report.StartTime.HasValue || report.EndTime.HasValue)
            {
                AddXlsxRow(ws, row++, "Начало", report.StartTime?.ToString("HH:mm") ?? "-");
                AddXlsxRow(ws, row++, "Окончание", report.EndTime?.ToString("HH:mm") ?? "-");
            }

            if (report.MediaFiles.Count > 0)
            {
                row++;
                ws.Cell(row, 1).Value = "Прикреплённые файлы";
                ws.Cell(row, 1).Style.Font.Bold = true;
                ws.Cell(row, 1).Style.Font.FontSize = 14;
                row++;

                foreach (var mf in report.MediaFiles)
                {
                    var text = !string.IsNullOrWhiteSpace(mf.Description)
                        ? $"- {mf.Name} ({mf.MimeType}) — {mf.Description.Trim()}"
                        : $"- {mf.Name} ({mf.MimeType})";
                    ws.Cell(row, 1).Value = text;
                    row++;
                }
            }

            if (report.Experience?.CheckList?.Items?.Count > 0)
            {
                var checkList = report.Experience.CheckList;
                row++;
                ws.Cell(row, 1).Value = "Чек-лист";
                ws.Cell(row, 1).Style.Font.Bold = true;
                ws.Cell(row, 1).Style.Font.FontSize = 14;
                row++;

                int eqCount = checkList.EquipmentWorkedCount;
                if (checkList.EquipmentNames != null && checkList.EquipmentNames.Count > eqCount)
                    eqCount = checkList.EquipmentNames.Count;

                var headers = new List<string> { "Параметр", "Значение", "Примечание" };
                for (int i = 0; i < eqCount; i++)
                {
                    string name = (checkList.EquipmentNames != null && i < checkList.EquipmentNames.Count && !string.IsNullOrWhiteSpace(checkList.EquipmentNames[i]))
                        ? checkList.EquipmentNames[i]
                        : $"Оборудование {i + 1}";
                    headers.Add(name);
                }

                int startCol = 1;
                for (int c = 0; c < headers.Count; c++)
                {
                    var cell = ws.Cell(row, startCol + c);
                    cell.Value = headers[c];
                    cell.Style.Font.Bold = true;
                    cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#F2F4F7");
                    cell.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
                    cell.Style.Border.OutsideBorderColor = XLColor.FromHtml("#CCCCCC");
                }
                row++;

                foreach (var item in checkList.Items)
                {
                    var rowValues = new List<string>
                    {
                        item.Name,
                        FormatCheckListValue(item.ValueType, item.Value),
                        string.IsNullOrWhiteSpace(item.Notes) ? "—" : item.Notes
                    };

                    for (int eqIdx = 0; eqIdx < eqCount; eqIdx++)
                    {
                        string? eqVal = (item.EquipmentValues != null && eqIdx < item.EquipmentValues.Count)
                            ? item.EquipmentValues[eqIdx]
                            : null;
                        rowValues.Add(FormatCheckListValue(item.ValueType, eqVal));
                    }

                    for (int c = 0; c < rowValues.Count; c++)
                    {
                        var cell = ws.Cell(row, startCol + c);
                        cell.Value = rowValues[c];
                        cell.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
                        cell.Style.Border.OutsideBorderColor = XLColor.FromHtml("#E5E5E5");
                    }
                    row++;
                }
            }

            if (report.ReportReview != null)
            {
                var rv = report.ReportReview;
                row++;
                ws.Cell(row, 1).Value = "Оценка";
                ws.Cell(row, 1).Style.Font.Bold = true;
                ws.Cell(row, 1).Style.Font.FontSize = 14;
                row++;

                AddXlsxRow(ws, row++, "Статус", rv.Status == ReportReviewStatus.Approved ? "Принят" : "Доработка");
                AddXlsxRow(ws, row++, "Комментарий", rv.Comment);
            }

            row += 2;
            ws.Cell(row, 1).Value = $"Дата формирования: {DateTime.Now:dd.MM.yyyy HH:mm}";
            ws.Cell(row, 1).Style.Font.FontSize = 9;

            ws.Columns().AdjustToContents();

            using var ms = new MemoryStream();
            workbook.SaveAs(ms);
            return ms.ToArray();
        }

        private static void AddXlsxRow(IXLWorksheet ws, int row, string label, string value)
        {
            ws.Cell(row, 1).Value = label;
            ws.Cell(row, 1).Style.Font.Bold = true;
            ws.Cell(row, 2).Value = value;
        }

        private static DocumentFormat.OpenXml.Wordprocessing.Table CreateOpenXmlCheckListTable(ExperienceCheckList checkList)
        {
            var table = new DocumentFormat.OpenXml.Wordprocessing.Table();

            int eqCount = checkList.EquipmentWorkedCount;
            if (checkList.EquipmentNames != null && checkList.EquipmentNames.Count > eqCount)
                eqCount = checkList.EquipmentNames.Count;

            var headers = new List<string> { "Параметр", "Значение", "Примечание" };
            for (int i = 0; i < eqCount; i++)
            {
                string name = (checkList.EquipmentNames != null && i < checkList.EquipmentNames.Count && !string.IsNullOrWhiteSpace(checkList.EquipmentNames[i]))
                    ? checkList.EquipmentNames[i]
                    : $"Оборудование {i + 1}";
                headers.Add(name);
            }

            var tableProperties = new TableProperties(
                new TableWidth { Width = "5000", Type = TableWidthUnitValues.Pct },
                new TableBorders(
                    new TopBorder { Val = BorderValues.Single, Size = 4, Color = "CCCCCC" },
                    new BottomBorder { Val = BorderValues.Single, Size = 4, Color = "CCCCCC" },
                    new LeftBorder { Val = BorderValues.Single, Size = 4, Color = "CCCCCC" },
                    new RightBorder { Val = BorderValues.Single, Size = 4, Color = "CCCCCC" },
                    new InsideHorizontalBorder { Val = BorderValues.Single, Size = 4, Color = "E5E5E5" },
                    new InsideVerticalBorder { Val = BorderValues.Single, Size = 4, Color = "E5E5E5" }
                ),
                new TableCellMarginDefault(
                    new TopMargin { Width = "80" },
                    new BottomMargin { Width = "80" },
                    new TableCellLeftMargin { Width = 120, Type = TableWidthValues.Dxa },
                    new TableCellRightMargin { Width = 120, Type = TableWidthValues.Dxa }
                )
            );
            table.AppendChild(tableProperties);

            var headerRow = new TableRow();
            headerRow.AppendChild(new TableRowProperties(new TableHeader()));
            foreach (var h in headers)
            {
                headerRow.AppendChild(CreateTableCell(h, isHeader: true));
            }
            table.AppendChild(headerRow);

            foreach (var item in checkList.Items)
            {
                var row = new TableRow();
                row.AppendChild(CreateTableCell(item.Name, isHeader: false));
                row.AppendChild(CreateTableCell(FormatCheckListValue(item.ValueType, item.Value), isHeader: false));
                row.AppendChild(CreateTableCell(string.IsNullOrWhiteSpace(item.Notes) ? "—" : item.Notes, isHeader: false));

                for (int eqIdx = 0; eqIdx < eqCount; eqIdx++)
                {
                    string? eqVal = (item.EquipmentValues != null && eqIdx < item.EquipmentValues.Count)
                        ? item.EquipmentValues[eqIdx]
                        : null;
                    row.AppendChild(CreateTableCell(FormatCheckListValue(item.ValueType, eqVal), isHeader: false));
                }

                table.AppendChild(row);
            }

            return table;
        }

        private static TableCell CreateTableCell(string text, bool isHeader)
        {
            var cellProps = new TableCellProperties();
            if (isHeader)
            {
                cellProps.AppendChild(new Shading { Val = ShadingPatternValues.Clear, Fill = "F2F4F7" });
            }

            var runProps = new RunProperties();
            if (isHeader)
                runProps.AppendChild(new Bold());
            runProps.AppendChild(new FontSize { Val = "18" }); // 9pt
            runProps.AppendChild(new RunFonts { Ascii = "Arial", HighAnsi = "Arial" });

            var paragraph = new Paragraph(
                new ParagraphProperties(new SpacingBetweenLines { Before = "40", After = "40", Line = "240", LineRule = LineSpacingRuleValues.Auto }),
                new Run(runProps, new Text(text ?? "") { Space = SpaceProcessingModeValues.Preserve })
            );

            return new TableCell(cellProps, paragraph);
        }

        private static string FormatCheckListValue(CheckListValueType valueType, string? value)
        {
            if (string.IsNullOrWhiteSpace(value))
                return "—";

            if (valueType == CheckListValueType.Bool)
            {
                if (string.Equals(value, "true", StringComparison.OrdinalIgnoreCase) || value == "1")
                    return "Да";
                if (string.Equals(value, "false", StringComparison.OrdinalIgnoreCase) || value == "0")
                    return "Нет";
            }

            return value;
        }
    }
}
