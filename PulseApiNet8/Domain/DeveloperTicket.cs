namespace Domain;

public enum DeveloperTicketStatus
{
    Open,
    WaitingApprove,
    Archive
}

public enum DeveloperTicketPriority
{
    Urgent,
    Moderate,
    Planned
}

public sealed class DeveloperTicket
{
    public int Id { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public string Title { get; set; } = "";
    public string Description { get; set; } = "";
    public string DeveloperComment { get; set; } = "";
    public DeveloperTicketStatus Status { get; set; } = DeveloperTicketStatus.Open;
    public DeveloperTicketPriority Priority { get; set; }

    public static string StatusValue(DeveloperTicketStatus status) => status switch
    {
        DeveloperTicketStatus.Open => "open",
        DeveloperTicketStatus.WaitingApprove => "waitingApprove",
        DeveloperTicketStatus.Archive => "Archive",
        _ => throw new ArgumentOutOfRangeException(nameof(status))
    };

    public static string PriorityValue(DeveloperTicketPriority priority) => priority.ToString().ToLowerInvariant();
}
