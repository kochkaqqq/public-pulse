using Application.Exceptions;
using Application.HelpFuncs;
using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;
using static Microsoft.EntityFrameworkCore.DbLoggerCategory.Database;

namespace Application.Reports.Commands.CreateReportWithMedia
{
	public class CreateReportWithMediaCommandHandler : IRequestHandler<CreateReportWithMediaCommand>
	{
		private readonly IDbContext _dbContext;

		public CreateReportWithMediaCommandHandler(IDbContext dbContext)
		{
			_dbContext = dbContext;
		}

		public async Task Handle(CreateReportWithMediaCommand request, CancellationToken cancellationToken)
		{
			var dbWorker = await _dbContext.Workers.Where(w => !w.IsArchive).FirstOrDefaultAsync(w => w.WorkerId == request.Report.Worker.WorkerId) ??
				throw new NotFoundException(nameof(Worker), request.Report.Worker.WorkerId.ToString());

			var dbExperience = await _dbContext.Experiences.FirstOrDefaultAsync(e => e.ExperienceId == request.Report.Experience.ExperienceId) ??
				throw new NotFoundException(nameof(Experience), request.Report.Experience.ExperienceId.ToString());

			var entity = new Report()
			{
				Worker = dbWorker,
				Experience = dbExperience,
				Date = DateTime.Now.Date.Date,
				StartTime = request.Report.StartTime,
				EndTime = request.Report.EndTime,
				UsedMaterials = request.Report.UsedMaterials ?? string.Empty,
				DoneWork = request.Report.DoneWork ?? string.Empty,
				IsWorkDone = request.Report.IsWorkDone,
				RemainWork = request.Report.Experience.RemainWork ?? string.Empty,
				FutureEquipment = request.Report.FutureEquipment ?? string.Empty,
				IsWorkplaceClean = request.Report.IsWorkplaceClean,
				IsWorkAccept = request.Report.IsWorkAccept,
				UpdateOn = DateTime.Now,
				MediaIds = Array.Empty<string>(),
				MediaFiles = new()
			};

			const long maxFileSize = 40 * 1024 * 1024;

			Directory.CreateDirectory(request.SavePath);

			foreach (var mediaFile in request.Files)
			{
				var newMediaFile = new MediaFile()
				{
					Name = Guid.NewGuid().ToString(),
					Description = mediaFile.Description,
					MimeType = mediaFile.MimeType,
					Report = entity
				};

				var fileName = newMediaFile.Name;
				var fileExtension = GetFileExtensionFunc.GetFileExtension(newMediaFile.MimeType);
				var fullFileName = $"{fileName}{fileExtension}";
				var filePath = Path.Combine(request.SavePath, fullFileName);

				await using var fileStream = new FileStream(filePath, FileMode.Create, FileAccess.Write, FileShare.None, 4096, true);

				//await mediaFile.FormFile.CopyToAsync(fileStream);

				entity.MediaFiles.Add(newMediaFile);
			}

			await _dbContext.Reports.AddAsync(entity);

			await _dbContext.SaveChangesAsync(cancellationToken);
		}
	}
}
