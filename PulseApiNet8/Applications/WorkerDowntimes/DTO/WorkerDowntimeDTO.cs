namespace Application.WorkerDowntimes.DTO
{
    public class WorkerDowntimeDTO
    {
        public static WorkerDowntimeDTO FromEntity(Domain.WorkerDowntime entity) => new()
        {
            Id = entity.Id,
            ExperienceId = entity.ExperienceId,
            WorkerId = entity.WorkerId,
            TimeStart = entity.TimeStart,
            TimeEnd = entity.TimeEnd,
            Reason = entity.Reason,
            Comment = entity.Comment
        };

        public int Id { get; set; }
        public int ExperienceId { get; set; }
        public int WorkerId { get; set; }
        public DateTime TimeStart { get; set; }
        public DateTime? TimeEnd { get; set; }
        public string Reason { get; set; } = string.Empty;
        public string? Comment { get; set; }
        public double? DurationMinutes => TimeEnd.HasValue
            ? Math.Max(0, Math.Round((TimeEnd.Value - TimeStart).TotalMinutes, 1))
            : null;
    }
}
