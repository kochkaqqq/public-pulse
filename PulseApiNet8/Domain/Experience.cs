using Domain.enums;
using Domain.Interfaces;
using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace Domain
{
	public class Experience : IValidatableObject, IArchivable
	{
		public int ExperienceId { get; set; }
		public Request Request { get; set; } = null!;
		public ICollection<Worker> Workers { get; set; } = null!;
		public DateTime Date { get; set; }
		public bool Garant { get; set; } = false;
		public bool IsSubcontractWork { get; set; }
		public string WorkPlan { get; set; } = string.Empty;
		public ExperienceDifficultyType DifficultyType { get; set; } = ExperienceDifficultyType.NoSurcharge;
		public string DoneWork { get; set; } = string.Empty;
		public string UsedMaterials { get; set; } = string.Empty;
		public bool IsWorkDone { get; set; } = false;
		public string RemainWork { get; set; } = string.Empty;
		public bool IsWorkPlaceClean { get; set; }
		public bool IsTaskAccepted { get; set; }
		public DateTime? TimeStart { get; set; } = null;
		public DateTime? TimeEnd { get; set; } = null;
		public ReportState ReportState { get; set; } = ReportState.None;
		public int? ReportId { get; set; }
		[JsonIgnore]
		public Report? Report { get; set; }
		public ExperienceCheckList? CheckList { get; set; }
		public AdditionalWork? AdditionalWork { get; set; }
		[JsonIgnore]
		public ExperienceWorkAssessment? WorkAssessment { get; set; }
		public ICollection<WorkerReportInfo> WorkerReportInfos { get; set; } = new List<WorkerReportInfo>();
		public ICollection<ExperienceEmailLog> EmailLogs { get; set; } = new List<ExperienceEmailLog>();

		[JsonIgnore]
		public bool IsArchive { get; set; } = false;

		public override bool Equals(object? obj)
		{
			if (obj == null || GetType() != obj.GetType())
				return false;
			return ExperienceId == ((obj as Experience) ?? new Experience()).ExperienceId;
		}

		public override int GetHashCode()
		{
			return ExperienceId.GetHashCode();
		}

		public override string ToString()
		{
			return "Выезд №" + ExperienceId;
		}

		public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
		{
			if (Request == null)
				yield return new ValidationResult($"{ExperienceId} does not have Request");

			if (Workers == null || Workers.Count == 0)
				yield return new ValidationResult($"{ExperienceId} does not have any Workers");
		}
	}
}
