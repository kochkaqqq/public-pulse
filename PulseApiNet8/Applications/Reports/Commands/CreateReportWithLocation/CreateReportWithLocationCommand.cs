using MediatR;

namespace Application.Reports.Commands.CreateReportWithLocation
{
	public class CreateReportWithLocationCommand : IRequest<int>
	{
		public int WorkerId { get; set; }
		public int ExperienceId { get; set; }
		public DateTime Time { get; set; }
		public double Latitude { get; set; }
		public double Longitude { get; set; }
	}
}
