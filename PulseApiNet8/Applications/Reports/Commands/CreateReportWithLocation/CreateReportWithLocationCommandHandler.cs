using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Application.Exceptions;

namespace Application.Reports.Commands.CreateReportWithLocation
{
	public class CreateReportWithLocationCommandHandler : IRequestHandler<CreateReportWithLocationCommand, int>
	{
		private readonly IDbContext _dbContext;

		public CreateReportWithLocationCommandHandler(IDbContext dbContext)
		{
			_dbContext = dbContext;
		}

		public async Task<int> Handle(CreateReportWithLocationCommand request, CancellationToken cancellationToken)
		{
			var dbWorker = await _dbContext.Workers.Where(w => !w.IsArchive).FirstOrDefaultAsync(w => w.WorkerId == request.WorkerId, cancellationToken)
				?? throw new NotFoundException(nameof(Worker), request.WorkerId.ToString());

			var dbExperience = await _dbContext.Experiences.FirstOrDefaultAsync(e => e.ExperienceId == request.ExperienceId, cancellationToken)
				?? throw new NotFoundException(nameof(Experience), request.ExperienceId.ToString());

			var report = new Report()
			{
				Worker = dbWorker,
				Experience = dbExperience,
				Date = DateTime.Now.Date,
				StartTime = request.Time,
				//Latitude = request.Latitude,
				//Longitude = request.Longitude,
				MediaFiles = new(),
				MediaIds = Array.Empty<string>(),
				Status = Domain.enums.ReportStatus.JustCreated,
			};

			await _dbContext.Reports.AddAsync(report, cancellationToken);
			await _dbContext.SaveChangesAsync(cancellationToken);

			return report.ReportId;
		}
	}
}
