using Domain;
using Domain.enums;
using MediatR;

namespace Application.Reports.Commands.UpdateReportStatus
{
	public class UpdateReportStatusCommand : IRequest
	{
		public int ExperienceId { get; set; }
		public ReportState ReportStatus { get; set; }
	}
}
