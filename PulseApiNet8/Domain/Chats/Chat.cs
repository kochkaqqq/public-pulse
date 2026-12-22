namespace Domain.Chats;

public static class ChatKinds
{
    public const string Direct = "direct", Group = "group", General = "general",
        ManagerTask = "managerTask", Experience = "experience", Assistant = "assistant";
}

public class Chat
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Kind { get; set; } = ChatKinds.Group;
    public string? Title { get; set; }
    public int? OwnerAdminId { get; set; }
    public int? DirectAdminLowId { get; set; }
    public int? DirectAdminHighId { get; set; }
    public int? ManagerTaskId { get; set; }
    public int? ExperienceId { get; set; }
    public int? OriginEntityId { get; set; }
    public string? ContextSnapshot { get; set; }
    public DateTime? ContextDeletedAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? LastMessageAt { get; set; }
    public long NextSequence { get; set; } = 1;
    public long Revision { get; set; } = 1;
    public ICollection<ChatMember> Members { get; set; } = new List<ChatMember>();
    public ICollection<ChatMessage> Messages { get; set; } = new List<ChatMessage>();
    public ICollection<ChatFrozenWorkerMember> FrozenWorkers { get; set; } = new List<ChatFrozenWorkerMember>();
}

public class ChatMember
{
    public Guid ChatId { get; set; }
    public int AdminId { get; set; }
    public DateTime JoinedAt { get; set; } = DateTime.UtcNow;
    public DateTime? LeftAt { get; set; }
    public long LastReadSequence { get; set; }
    public bool IsMuted { get; set; }
}

public class ChatFrozenWorkerMember
{
    public Guid ChatId { get; set; }
    public int AdminId { get; set; }
}

public class ChatMessage
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ChatId { get; set; }
    public long Sequence { get; set; }
    public int? AuthorAdminId { get; set; }
    public string AuthorKind { get; set; } = "user";
    public Guid? AssistantRunId { get; set; }
    public string? ReferencesJson { get; set; }
    public Guid ClientMessageId { get; set; }
    public string RequestFingerprint { get; set; } = "";
    public string? Text { get; set; }
    public Guid? ReplyToMessageId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? EditedAt { get; set; }
    public DateTime? DeletedAt { get; set; }
    public long Version { get; set; } = 1;
    public ICollection<ChatAttachment> Attachments { get; set; } = new List<ChatAttachment>();
}

public static class AttachmentStates
{
    public const string Uploading = "uploading", Pending = "pending", Attached = "attached",
        DeletePending = "deletePending", Deleted = "deleted";
}

public class ChatAttachment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ChatId { get; set; }
    public int UploadedByAdminId { get; set; }
    public Guid? MessageId { get; set; }
    public string StorageKey { get; set; } = "";
    public string OriginalFileName { get; set; } = "";
    public string ContentType { get; set; } = "";
    public long Size { get; set; }
    public string State { get; set; } = AttachmentStates.Uploading;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ExpiresAt { get; set; }
    public DateTime? DeletedAt { get; set; }
}

public class NotificationDevice
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public int AdminId { get; set; }
    public Guid InstallationId { get; set; }
    public string Platform { get; set; } = "";
    public string Provider { get; set; } = "fcm";
    public string Token { get; set; } = "";
    public string TokenHash { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public bool IsEnabled { get; set; } = true;
}
