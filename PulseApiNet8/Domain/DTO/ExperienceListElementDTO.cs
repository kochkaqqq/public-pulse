using Domain.enums;

namespace Domain.DTO
{
	public class ExperienceListElementDTO
	{
		public int ExperienceId { get; set; }
		public DateTime Date { get; set; }
		public string ClientName { get; set; } = string.Empty;
		public string ReasonRequest { get; set; } = string.Empty;
		public DateTime? StartTime { get; set; }
		public DateTime? TimeEnd { get; set; }
		public string WorkerList { get; set; } = string.Empty;
		public string WorkPlan { get; set; } = string.Empty;
		public string DoneWork { get; set; } = string.Empty;
        public ReportState ReportState { get; set; } = ReportState.None;
		public string UsedMaterials { get; set; } = string.Empty;
        public bool IsAnyMediaFiles { get; set; } = false;
		public IEnumerable<string>? MediaFilesLinks { get; set; }

		public int? ReportId { get; set; }
		public DateTime? MyTimeStart { get; set; }
		public DateTime? MyTimeEnd { get; set; }
		public bool HasActiveDowntime { get; set; }
		public string? ActiveDowntimeReason { get; set; }
		public int? ActiveDowntimeId { get; set; }
		public bool IsMyExperience { get; set; }
    }
}
