using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Application.Exceptions;

namespace Application.Reports.Commands.UpdateReportStatus
{
	public class UpdateReportStatusCommandHandler : IRequestHandler<UpdateReportStatusCommand>
	{
		private readonly IDbContext _dbContext;

		public UpdateReportStatusCommandHandler(IDbContext dbContext)
		{
			_dbContext = dbContext;
		}

		public async Task Handle(UpdateReportStatusCommand request, CancellationToken cancellationToken)
		{
			
			var dbExp = await _dbContext.Experiences.FirstOrDefaultAsync(e => e.ExperienceId == request.ExperienceId, cancellationToken);

			if ( dbExp == null)
			{
				throw new NotFoundException(nameof(Experience), request.ExperienceId.ToString());
			}

			dbExp.ReportState = request.ReportStatus;

			await _dbContext.SaveChangesAsync(cancellationToken);
		}
	}
}
