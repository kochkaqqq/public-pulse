using Application.Reports.Commands.CreateReport;
using Application.Reports.Commands.UpdateReport;
using MediatR;
using Microsoft.AspNetCore.Mvc;
using Application.Reports.Queries.GetReportList;
using Application.Exceptions;
using Application.Reports.Queries.GetReportDetails;
using Application.Reports.Commands.DeleteReport;
using Application.Reports.Queries.GeteportListByExperience;
using Application.Reports.Queries.GetReportListByClientFilter;
using Microsoft.AspNetCore.StaticFiles;
using Application.Reports.Commands.CreateReportWithLocation;
using Application.WorkerReportInfo.Commands.AddWorkerReportInfo;
using Application.WorkerReportInfo.Commands.FillWorkerReportInfo;
using Application.Reports.Queries.GetReportByExperience;
using Application.Managers.Commands.UpdateManager;
using Application.Reports.Commands.UpdateManagerComment;

namespace WebApiV2.EndPoints
{
	public static class ReportEndPoints 
	{
		public static void UseReportEndPoints(this WebApplication app)
		{
			// Queries
			app.GetReportList();
			app.GetReport();
			app.GetReportByExperience();
			app.GetReportDTOList();
			app.DownloadFile();
			//app.GetStaticFile();

			// Commands
			app.AddReport();
			app.UpdateReport();
			app.DeleteReport();
			app.SaveFile();
			app.CreateReportWithMedia();
			app.CreateReportWithLocation();
			app.UpdateManagerComment();


            app.AddWorkerReportInfo();
			app.FillWorkerReportInfo();

        }

		private static void GetReportList(this WebApplication app)
		{
			app.MapPost("/reports/GetList", static async ([FromQuery] int? id, IMediator mediator, CancellationToken cancellationToken, ILogger<Program> logger) =>
			{
				try
				{
					var query = new GetReportListQuery();
					if (id != null)
						query.WorkerId = id.Value;
					var res = await mediator.Send(query, cancellationToken);
					return Results.Ok(res);
				}
				catch (Exception ex)
				{
					logger.LogError(ex.Message);
					return Results.NotFound(ex.Message);
				}
			});
		}

		private static void GetReport(this WebApplication app)
		{
			app.MapGet("/reports/GetReport", static async (IMediator mediator, CancellationToken cancellationToken, ILogger<Program> logger, [FromQuery] int id) =>
			{
				try
				{
					var res = await mediator.Send(new GetReportQuery() { Id = id }, cancellationToken);
					return Results.Ok(res);
				}
				catch (NotFoundException ex)
				{
					logger.LogError(ex.Message);
					return Results.NotFound(ex.Message);
				}
			});
		}

		//archive, not using 
		private static void GetReportListByExperience(this WebApplication app)
		{
			app.MapGet("/reports/GetReportListByExperience", async (IMediator mediator, CancellationToken cancellationToken, ILogger<Program> logger, [FromQuery] int ExperienceId) =>
			{
				try
				{
					var res = await mediator.Send(new GetReportListByExperienceQuery() { ExperienceId = ExperienceId }, cancellationToken);
					return Results.Ok(res);
				}
				catch (NotFoundException ex)
				{
					logger.LogError(ex.Message);
					return Results.NotFound(ex.Message);
				}
			});
		}

		private static void GetReportByExperience(this WebApplication app)
		{
			app.MapGet("/reports/GetReportByExperience", async (IMediator mediator, CancellationToken cancellationToken, ILogger<Program> logger, [FromQuery] int ExperienceId) =>
			{
				try
				{
					var res = await mediator.Send(new GetReportByExperienceQuery() { ExperienceId = ExperienceId }, cancellationToken);
					return Results.Ok(res);
				}
				catch (NotFoundException ex)
				{
					logger.LogError(ex.Message);
					return Results.NotFound(ex.Message);
				}
			});
        }

        private static void GetReportDTOList(this WebApplication app)
		{
			app.MapPost("/reports/GetReportDTOListByClientFilter", static async (IMediator mediator, [FromBody] GetReportListByClientFilterQuery query, CancellationToken cancellationToken, ILogger<Program> logger) =>
			{
				try
				{
					var res = await mediator.Send(query, cancellationToken);
					return Results.Ok(res);
				}
				catch (Exception ex)
				{
					logger.LogError(ex.Message);
					return Results.NotFound(ex.Message);
				}
			});
		}

		private static void AddReport(this WebApplication app)
		{
			app.MapPost("/reports/AddReport", static async (IMediator mediator, CancellationToken cancellationToken,
				ILogger<Program> logger, [FromBody] CreateReportCommand command) =>
			{
				try
				{
					var res = await mediator.Send(command, cancellationToken);
					return Results.Ok(res);
				}
				catch (NotFoundException ex)
				{
					logger.LogError(ex.Message);
					return Results.NotFound(ex.Message);
				}
			});
		}

		private static void UpdateReport(this WebApplication app)
		{
			app.MapPut("/reports/UpdateReport", static async ([FromBody] UpdateReportCommand request, IMediator mediator) =>
			{
				try
				{
					var res = await mediator.Send(request);
					return Results.Ok(res);
				}
				catch
				{
					return Results.BadRequest();
				}
			});	
		}

		private static void DeleteReport(this WebApplication app)
		{
			app.MapDelete("/reports/DeleteReport", static async (IMediator mediator, CancellationToken cancellationToken, ILogger<Program> logger, [FromQuery] int id) =>
			{
				try
				{
					await mediator.Send(new DeleteReportCommand() { Id = id }, cancellationToken);
					return Results.Ok();
				}
				catch (NotFoundException ex)
				{
					logger.LogError(ex.Message);
					return Results.NotFound(ex.Message);
				}
			});
		}

		private static void SaveFile(this WebApplication app)
		{
			app.MapPost("/reports/saveFile", async (HttpRequest request, IWebHostEnvironment _enviroment) =>
			{
				const long maxFileSize = 40 * 1024 * 1024; 

				var file = request.Form.Files[0];

				if (file.Length > maxFileSize)
				{
					return Results.BadRequest(new
					{
						ErrorCode = "FILE_TOO_LARGE",
						Message = $"Файл превышает максимальный размер {maxFileSize / (1024 * 1024)} МБ",
						MaxAllowedSize = maxFileSize,
						ActualSize = file.Length
					});
				}

				var uploadsFolder = Path.Combine(_enviroment.ContentRootPath, "Uploads");
				Directory.CreateDirectory(uploadsFolder);

				var newName = Guid.NewGuid().ToString();
				var originalFileName = file.FileName;
				//var desc = file.Headers.;
				var fileExtension = Path.GetExtension(originalFileName);
				var newFileName = $"{newName}{fileExtension}";
				var filePath = Path.Combine(uploadsFolder, newFileName);

				using (var stream = new FileStream(filePath, FileMode.Create))
				{
					await file.CopyToAsync(stream);
				}

				return Results.Ok(new
				{
					FileName = newName,
					Size = file.Length,
					SavedPath = filePath
				});
			});
		}

		private static void DownloadFile(this WebApplication app)
		{
			app.MapGet("/reports/GetMedia", async ([FromQuery] string fileId, HttpContext context) =>
			{
				var uploadsFolder = Path.Combine(Directory.GetCurrentDirectory(), "Uploads");
				var files = Directory.GetFiles(uploadsFolder, $"{fileId}.*");

				if (files.Length == 0)
				{
					return Results.NotFound(new { Error = "File not found" });
				}

				var filePath = files[0];
				var fileName = Path.GetFileName(filePath);
				var mimeType = GetMimeType(filePath);
				var fileExtension = Path.GetExtension(filePath).TrimStart('.');

				// Добавляем заголовки
				context.Response.Headers.Append("X-File-Type", fileExtension);
				context.Response.Headers.Append("X-Content-Type", mimeType);
				context.Response.Headers.Append("X-File-Name", fileName);
				context.Response.Headers.Append("Cache-Control", "no-cache, no-store, must-revalidate");

				return Results.File(
					File.OpenRead(filePath),
					mimeType,
					fileName
				);
			});
		}

		private static void CreateReportWithMedia(this WebApplication app)
		{
			app.MapPost("/reports/CreateReportWithMedia", async (IWebHostEnvironment _enviroment, HttpRequest request, IMediator mediator) =>
			{
				//var form = await request.ReadFormAsync();
				//var files = form.Files;
				//var metadataJson = form["reportMetadata"];

				//if (string.IsNullOrEmpty(metadataJson))
				//	return Results.BadRequest("Metadata is required");

				//var report = JsonSerializer.Deserialize<Report>(metadataJson);

				//if (report == null)
				//	return Results.BadRequest("Invalid metadata format");

				//var mediaFiles = new List<MediaFile>();

				//foreach (var file in files)
				//{
				//	var disposition = ContentDispositionHeaderValue.Parse(file.ContentDisposition);

				//	var mimeType = GetHeaderValue(file, "mimeType");
				//	var description = GetHeaderValue(file, "description");

				//	var mediaFile = new MediaFile()
				//	{
				//		FormFile = file,
				//		MimeType = mimeType,
				//		Description = description,
				//	};

				//	mediaFiles.Add(mediaFile);
				//}

				//var command = new CreateReportWithMediaCommand()
				//{
				//	Report = report,
				//	Files = mediaFiles,
				//	SavePath = Path.Combine(_enviroment.ContentRootPath, "Uploads")
				//};

				//try
				//{
				//	await mediator.Send(command);
				//	return Results.Ok();
				//}
				//catch
				//{
				//	return Results.Problem();
				//}
			});
		}

		private static void GetStaticFile(this WebApplication app)
		{
			app.MapGet("/reports/media", static ([FromQuery] string fileId) =>
			{
				if (string.IsNullOrEmpty(fileId))
					return Results.BadRequest("Invalid file name");

				var uploadsPath = Path.Combine(Directory.GetCurrentDirectory(), "Uploads");
				var imagePath = Path.Combine(uploadsPath, fileId);

				if (!System.IO.File.Exists(imagePath))
				{
					return Results.NotFound();
				}

				var mimeType = GetMimeType(imagePath);
				return Results.File(imagePath, contentType: mimeType);
			});
		}

		private static void CreateReportWithLocation(this WebApplication app)
		{
			app.MapPost("/reports/CreateReportWithLocation", async static (IMediator mediator, CancellationToken cancellationToken, [FromBody] CreateReportWithLocationCommand command) =>
			{
				try
				{
					var res = await mediator.Send(command);
					return Results.Ok(res);
				}
				catch
				{
					return Results.Problem();
				}
			});
		}
		
		private static void AddWorkerReportInfo(this WebApplication app)
		{
			app.MapPost("/reports/AddWorkerReportInfo", async (IMediator mediator, CancellationToken cancellationToken, [FromBody] AddWorkerReportInfoCommand command) =>
			{
				try
				{
					var res = await mediator.Send(command);
					return Results.Ok();
				}
				catch (NotFoundException)
				{
					return Results.NotFound();
				}
				catch (NoAccessException)
				{
					return Results.Problem();
				}
			});
		}

		private static void FillWorkerReportInfo(this WebApplication app)
		{
			app.MapPost("/reports/FillWorkerReportInfo", async (IMediator mediator, CancellationToken cancellationToken, [FromBody] FillWorkerReportInfoCommand command) =>
			{
				try
				{
					await mediator.Send(command);
					return Results.Ok();
				}
				catch (NotFoundException)
				{
					return Results.NotFound();
				}
			});
		}

		private static void UpdateManagerComment(this WebApplication app)
		{
			app.MapPost("/reports/UpdateManagerComment", async (IMediator mediator, [FromBody] UpdateManagerCommentCommand command) =>
			{
				try
				{
					await mediator.Send(command);
					return Results.Ok();
				}
				catch (NotFoundException)
				{
					return Results.NotFound();
				}
				catch
				{
					return Results.Problem();
				}
			});
		}

		static string GetMimeType(string filePath)
		{
			var provider = new FileExtensionContentTypeProvider();
			if (!provider.TryGetContentType(filePath, out var contentType))
			{
				contentType = "application/octet-stream";
			}
			return contentType;
		}

		private static string GetHeaderValue(IFormFile file, string headerName)
		{
			if (string.IsNullOrEmpty(file.ContentDisposition))
				return null;

			return file.Headers[headerName].FirstOrDefault();
		}
	}
}
