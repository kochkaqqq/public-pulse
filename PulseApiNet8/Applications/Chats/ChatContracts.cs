using System.Text.Json.Serialization;

namespace Application.Chats;

public class ChatOptions
{
    public bool Enabled { get; set; }
    public bool DeliveryEnabled { get; set; }
    public bool CleanupEnabled { get; set; }
    public int DeliveryTimeoutSeconds { get; set; } = 5;
    public int UploadLifetimeHours { get; set; } = 24;
    public int CleanupIntervalSeconds { get; set; } = 300;
    public int ForegroundTtlSeconds { get; set; } = 60;
}

public sealed class ChatException(int status, string code, string message) : Exception(message)
{
    public int Status { get; } = status;
    public string Code { get; } = code;
    public static ChatException Unavailable() => new(404, "resource_unavailable", "Ресурс недоступен.");
    public static ChatException Invalid(string message) => new(400, "validation_failed", message);
    public static ChatException Forbidden() => new(403, "action_forbidden", "Действие запрещено.");
}

public record ChatActor(int AdminId, int SessionVersion);
public record Page<T>(IReadOnlyList<T> Items, string? NextCursor);
public record ChatUser(int AdminId, string DisplayName, bool IsManagement);
public record MemberDto(int AdminId, string DisplayName, bool IsOwner);
public record ContextDto(string Type, int Id, bool IsDeleted);
public record PermissionsDto(bool CanSend, bool CanManageMembers, bool CanLeave, bool CanTransferOwnership);
public record AttachmentDto(Guid Id, string FileName, string ContentType, long Size, DateTime? ExpiresAt = null);
public record AuthorDto(int? AdminId, string DisplayName, string Kind = "user");
public record ReplyDto(Guid Id, string Sequence, AuthorDto Author, string? Preview, bool IsDeleted);
public record MessageDto(Guid Id, Guid ChatId, string Sequence, Guid ClientMessageId, AuthorDto Author,
    string? Text, IReadOnlyList<AttachmentDto> Attachments, ReplyDto? ReplyTo,
    DateTime CreatedAt, DateTime? EditedAt, DateTime? DeletedAt, string Version,
    Guid? AssistantRunId = null, IReadOnlyList<Application.AiAssistant.AssistantReference>? References = null);
public record MessagePreview(Guid Id, string Sequence, int? AuthorAdminId, string Preview, DateTime CreatedAt, string AuthorKind = "user");
public record ChatDto(Guid Id, string Kind, string Title, ContextDto? Context, MessagePreview? LastMessage,
    int UnreadCount, string LastReadSequence, bool IsMuted, string Revision, PermissionsDto Permissions,
    string? ReadOnlyReason, DateTime CreatedAt, int? OwnerAdminId, int MemberCount);
public record MessagePage(IReadOnlyList<MessageDto> Items, bool HasOlder, bool HasNewer,
    string? OldestSequence, string? NewestSequence);
public record ReadDto(string LastReadSequence, int UnreadCount);
public record ChatEvent(Guid EventId, Guid ChatId, string Revision, string? Reason = null,
    Guid? MessageId = null, bool? HasAccess = null);
public record ChatChange(Guid ChatId, string Reason, Guid? MessageId = null, int? ActorAdminId = null,
    IReadOnlyList<int>? AccessRecipients = null);
public record ResourceResult<T>(T Value, bool Created);
public record SendMessageBody(Guid ClientMessageId, string? Text, Guid? ReplyToMessageId, Guid[]? AttachmentIds);
public record EditMessageBody(string? Text, string ExpectedVersion);
public record CreateGroupBody(string Title, int[] MemberAdminIds);
public record RegisterDeviceBody(string Platform, string Provider, string Token);

public interface IChatEventPublisher
{
    // Best effort. Implementations must never throw after the database commit.
    Task PublishAsync(ChatChange change);
}

public interface IChatFileStore
{
    Task UploadAsync(string key, Stream content, string contentType, CancellationToken ct);
    Task<Stream> OpenReadAsync(string key, CancellationToken ct);
    Task DeleteAsync(string key, CancellationToken ct);
}
