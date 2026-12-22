using Domain.DTO;
using Domain.DTO.Clients;
using Domain.DTO.Requests;
using Domain.enums;
using System.ComponentModel.DataAnnotations;

namespace Domain.Filters
{
	public class ExperienceFilter : IValidatableObject
	{
		public ClientSelectionDTO? Client { get; set; } = null;
		public RequestSelectionDTO? Request { get; set; } = null;
		public List<WorkerDTO>? Workers { get; set; } = null;
		public DateTime? FromDate { get; set; } = null;
		public DateTime? ToDate { get; set; } = null;
		public bool? Garant { get; set; } = null;
		public bool? IsSubcontractWork { get; set; }
		public string WorkPlan { get; set; } = string.Empty;
		public ExperienceDifficultyType[]? DifficultyTypes { get; set; }
		public bool IncludeUnspecifiedDifficulty { get; set; }
		public string DoneWork { get; set; } = string.Empty;
		public string UsedMaterials { get; set; } = string.Empty;
		public bool? IsWorkDone { get; set; } = null;
		public string RemainWork { get; set; } = string.Empty;
		public bool? IsWorkPlaceClean { get; set; } = null;
		public bool? IsTaskAccepted { get; set; } = null;
		public ReportState? ReportState { get; set; } = null;
		public bool? HasReport { get; set; }
		public WorkAssessmentFilter? WorkAssessment { get; set; }
		public WorkAssessmentReasonType[]? WorkAssessmentReasons { get; set; }
		public int? AdditionalWorkFilter { get; set; }
		public SearchMode SearchMode { get; set; } = SearchMode.All;
		public string SearchText { get; set; } = string.Empty;

		public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
		{
			if (DifficultyTypes?.Any(difficulty => !Enum.IsDefined(difficulty)) == true)
				yield return new ValidationResult("Неизвестная категория сложности.", [nameof(DifficultyTypes)]);
			if (WorkAssessment is { } assessment && !Enum.IsDefined(assessment))
				yield return new ValidationResult("Неизвестный результат оценки работы.", [nameof(WorkAssessment)]);
			if (WorkAssessmentReasons?.Any(reason => !Enum.IsDefined(reason)) == true)
				yield return new ValidationResult("Неизвестная причина замечаний.", [nameof(WorkAssessmentReasons)]);
			if (WorkAssessmentReasons is { Length: > 0 } && WorkAssessment != WorkAssessmentFilter.HasRemarks)
				yield return new ValidationResult("Причины доступны для фильтра «Есть замечания».", [nameof(WorkAssessmentReasons)]);
		}
	}
}
