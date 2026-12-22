using Domain.enums;

namespace Domain;

public sealed class ExperienceWorkAssessment
{
    public int ExperienceId { get; set; }
    public bool HasRemarks { get; set; }
    public ICollection<ExperienceWorkAssessmentReason> Reasons { get; set; } = new List<ExperienceWorkAssessmentReason>();
}

public sealed class ExperienceWorkAssessmentReason
{
    public int ExperienceId { get; set; }
    public WorkAssessmentReasonType Type { get; set; }
    public int[] WorkerIds { get; set; } = [];
    public string? OtherText { get; set; }
}
