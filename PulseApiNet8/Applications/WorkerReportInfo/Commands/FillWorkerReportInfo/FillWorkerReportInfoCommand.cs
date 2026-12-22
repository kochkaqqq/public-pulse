using MediatR;

namespace Application.WorkerReportInfo.Commands.FillWorkerReportInfo
{
	public class FillWorkerReportInfoCommand : IRequest
	{
		public int ExperienceId { get; set; }
		public int? ReportId { get; set; }
		public int WorkerId { get; set; }
        [System.Text.Json.Serialization.JsonConverter(typeof(Application.WorkerDowntimes.LocalDateTimeConverter))]
        public DateTime? TimeStart { get; set; }
        [System.Text.Json.Serialization.JsonConverter(typeof(Application.WorkerDowntimes.LocalDateTimeConverter))]
        public DateTime? TimeEnd
        {
            get => timeEnd;
            set { timeEnd = value; HasTimeEnd = true; }
        }
        private DateTime? timeEnd;
        // Omission preserves the end; explicit null clears it.
        [System.Text.Json.Serialization.JsonIgnore]
        public bool HasTimeEnd { get; private set; }
	}
}
