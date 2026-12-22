using MediatR;

namespace Application.Chats;

public record ListChats(ChatActor Actor, string? Cursor, int Limit) : IRequest<Page<ChatDto>>;
public record GetChat(ChatActor Actor, Guid ChatId) : IRequest<ChatDto>;
public record ListChatUsers(ChatActor Actor, string? Search, string? Cursor, int Limit) : IRequest<Page<ChatUser>>;
public record ListChatMembers(ChatActor Actor, Guid ChatId, string? Cursor, int Limit) : IRequest<Page<MemberDto>>;
public record ResolveChat(ChatActor Actor, string Kind, int? Target) : IRequest<ResourceResult<ChatDto>>;
public record CreateChatGroup(ChatActor Actor, CreateGroupBody Body) : IRequest<ChatDto>;
public record ListChatMessages(ChatActor Actor, Guid ChatId, string? Before, string? After, int Limit) : IRequest<MessagePage>;
public record GetChatMessage(ChatActor Actor, Guid ChatId, Guid MessageId) : IRequest<MessageDto>;
public record SendChatMessage(ChatActor Actor, Guid ChatId, SendMessageBody Body) : IRequest<ResourceResult<MessageDto>>;
public record EditChatMessage(ChatActor Actor, Guid ChatId, Guid MessageId, EditMessageBody Body) : IRequest<MessageDto>;
public record DeleteChatMessage(ChatActor Actor, Guid ChatId, Guid MessageId) : IRequest;
public record MarkChatRead(ChatActor Actor, Guid ChatId, string Sequence) : IRequest<ReadDto>;
public record ListMessageReaders(ChatActor Actor, Guid ChatId, Guid MessageId, string? Cursor, int Limit) : IRequest<Page<MemberDto>>;
public record RenameChat(ChatActor Actor, Guid ChatId, string Title) : IRequest;
public record AddChatMembers(ChatActor Actor, Guid ChatId, int[] AdminIds) : IRequest;
public record RemoveChatMember(ChatActor Actor, Guid ChatId, int AdminId) : IRequest;
public record LeaveChat(ChatActor Actor, Guid ChatId) : IRequest;
public record TransferChat(ChatActor Actor, Guid ChatId, int AdminId) : IRequest;
public record SetChatPreferences(ChatActor Actor, Guid ChatId, bool IsMuted) : IRequest;

public class ChatRequestHandlers(ChatService chats) :
    IRequestHandler<ListChats, Page<ChatDto>>, IRequestHandler<GetChat, ChatDto>,
    IRequestHandler<ListChatUsers, Page<ChatUser>>, IRequestHandler<ListChatMembers, Page<MemberDto>>,
    IRequestHandler<ResolveChat, ResourceResult<ChatDto>>, IRequestHandler<CreateChatGroup, ChatDto>,
    IRequestHandler<ListChatMessages, MessagePage>, IRequestHandler<GetChatMessage, MessageDto>,
    IRequestHandler<SendChatMessage, ResourceResult<MessageDto>>, IRequestHandler<EditChatMessage, MessageDto>,
    IRequestHandler<DeleteChatMessage>, IRequestHandler<MarkChatRead, ReadDto>,
    IRequestHandler<ListMessageReaders, Page<MemberDto>>, IRequestHandler<RenameChat>,
    IRequestHandler<AddChatMembers>, IRequestHandler<RemoveChatMember>, IRequestHandler<LeaveChat>,
    IRequestHandler<TransferChat>, IRequestHandler<SetChatPreferences>
{
    public Task<Page<ChatDto>> Handle(ListChats r, CancellationToken ct) => chats.ListAsync(r.Actor, r.Cursor, r.Limit, ct);
    public Task<ChatDto> Handle(GetChat r, CancellationToken ct) => chats.GetAsync(r.Actor, r.ChatId, ct);
    public Task<Page<ChatUser>> Handle(ListChatUsers r, CancellationToken ct) => chats.UsersAsync(r.Actor, r.Search, r.Cursor, r.Limit, ct);
    public Task<Page<MemberDto>> Handle(ListChatMembers r, CancellationToken ct) => chats.MembersAsync(r.Actor, r.ChatId, r.Cursor, r.Limit, ct);
    public Task<ResourceResult<ChatDto>> Handle(ResolveChat r, CancellationToken ct) => chats.ResolveAsync(r.Actor, r.Kind, r.Target, ct);
    public Task<ChatDto> Handle(CreateChatGroup r, CancellationToken ct) => chats.CreateGroupAsync(r.Actor, r.Body, ct);
    public Task<MessagePage> Handle(ListChatMessages r, CancellationToken ct) => chats.MessagesAsync(r.Actor, r.ChatId, r.Before, r.After, r.Limit, ct);
    public Task<MessageDto> Handle(GetChatMessage r, CancellationToken ct) => chats.MessageAsync(r.Actor, r.ChatId, r.MessageId, ct);
    public Task<ResourceResult<MessageDto>> Handle(SendChatMessage r, CancellationToken ct) => chats.SendAsync(r.Actor, r.ChatId, r.Body, ct);
    public Task<MessageDto> Handle(EditChatMessage r, CancellationToken ct) => chats.EditAsync(r.Actor, r.ChatId, r.MessageId, r.Body, ct);
    public Task Handle(DeleteChatMessage r, CancellationToken ct) => chats.DeleteAsync(r.Actor, r.ChatId, r.MessageId, ct);
    public Task<ReadDto> Handle(MarkChatRead r, CancellationToken ct) => chats.ReadAsync(r.Actor, r.ChatId, r.Sequence, ct);
    public Task<Page<MemberDto>> Handle(ListMessageReaders r, CancellationToken ct) => chats.ReadersAsync(r.Actor, r.ChatId, r.MessageId, r.Cursor, r.Limit, ct);
    public Task Handle(RenameChat r, CancellationToken ct) => chats.RenameAsync(r.Actor, r.ChatId, r.Title, ct);
    public Task Handle(AddChatMembers r, CancellationToken ct) => chats.AddMembersAsync(r.Actor, r.ChatId, r.AdminIds, ct);
    public Task Handle(RemoveChatMember r, CancellationToken ct) => chats.RemoveMemberAsync(r.Actor, r.ChatId, r.AdminId, ct);
    public Task Handle(LeaveChat r, CancellationToken ct) => chats.LeaveAsync(r.Actor, r.ChatId, ct);
    public Task Handle(TransferChat r, CancellationToken ct) => chats.TransferAsync(r.Actor, r.ChatId, r.AdminId, ct);
    public Task Handle(SetChatPreferences r, CancellationToken ct) => chats.PreferencesAsync(r.Actor, r.ChatId, r.IsMuted, ct);
}
