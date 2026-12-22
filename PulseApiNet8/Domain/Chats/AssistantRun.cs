namespace Domain.Chats;

public static class AssistantRunStatuses
{
    public const string Queued = "queued", Running = "running", Completed = "completed",
        Failed = "failed", Cancelled = "cancelled";
}

public sealed class AssistantRun
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ChatId { get; set; }
    public Guid QuestionMessageId { get; set; }
    public Guid? AnswerMessageId { get; set; }
    public string Status { get; set; } = AssistantRunStatuses.Queued;
    public int Attempts { get; set; }
    public Guid? LeaseToken { get; set; }
    public DateTime? LeaseExpiresAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime AvailableAt { get; set; } = DateTime.UtcNow;
    public DateTime? FinishedAt { get; set; }
    public string? ErrorCode { get; set; }
    public long InputTokens { get; set; }
    public long OutputTokens { get; set; }
    public int ModelCalls { get; set; }
    public int ToolCalls { get; set; }
    public long DurationMilliseconds { get; set; }
}
