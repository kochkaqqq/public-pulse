using MediatR;

namespace Application.WorkerReportInfo.Commands.AddWorkerReportInfo
{
	public class AddWorkerReportInfoCommand : IRequest<Unit>
	{
		public int ExperienceId { get; set; }
		public int WorkerId { get; set; }
		public double? Latitude { get; set; }
		public double? Longitude { get; set; }
		public string? Location { get; set; }
        [System.Text.Json.Serialization.JsonConverter(typeof(Application.WorkerDowntimes.LocalDateTimeConverter))]
        public DateTime TimeStart { get; set; }
	}
}
