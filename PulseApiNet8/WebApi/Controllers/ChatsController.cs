using Application.Chats;
using Domain.Chats;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebApi.Models;

namespace WebApi.Controllers;

[ApiController, Authorize, Route("chats"), ServiceFilter(typeof(ChatApiFilter))]
public class ChatsController(IMediator mediator, ChatFileService files) : ControllerBase
{
    private ChatActor Actor => ChatIdentity.Actor(User);
    [HttpGet]
    public Task<Page<ChatDto>> List(string? cursor, int limit = 50, CancellationToken ct = default)
        => mediator.Send(new ListChats(Actor, cursor, limit), ct);
    [HttpGet("users")]
    public Task<Page<ChatUser>> Users(string? search, string? cursor, int limit = 50, CancellationToken ct = default)
        => mediator.Send(new ListChatUsers(Actor, search, cursor, limit), ct);
    [HttpGet("{chatId:guid}")]
    public Task<ChatDto> Get(Guid chatId, CancellationToken ct) => mediator.Send(new GetChat(Actor, chatId), ct);
    [HttpGet("{chatId:guid}/members")]
    public Task<Page<MemberDto>> Members(Guid chatId, string? cursor, int limit = 50, CancellationToken ct = default)
        => mediator.Send(new ListChatMembers(Actor, chatId, cursor, limit), ct);

    public record DirectBody(int PeerAdminId);
    public record TitleBody(string Title);
    public record MembersBody(int[] AdminIds);
    public record AdminBody(int AdminId);
    public record PreferencesBody(bool IsMuted);
    public record ReadBody(string LastReadSequence);

    private async Task<IActionResult> Resolve(string kind, int? target, CancellationToken ct)
    {
        var result = await mediator.Send(new ResolveChat(Actor, kind, target), ct);
        return StatusCode(result.Created ? 201 : 200, result.Value);
    }
    [HttpPost("direct")]
    public Task<IActionResult> Direct(DirectBody body, CancellationToken ct) => Resolve(ChatKinds.Direct, body.PeerAdminId, ct);
    [HttpPost("assistant")]
    public Task<IActionResult> Assistant(CancellationToken ct) => Resolve(ChatKinds.Assistant, null, ct);
    [HttpPost("general")]
    public Task<IActionResult> General(CancellationToken ct) => Resolve(ChatKinds.General, null, ct);
    [HttpPost("manager-tasks/{managerTaskId:int}")]
    public Task<IActionResult> TaskChat(int managerTaskId, CancellationToken ct) => Resolve(ChatKinds.ManagerTask, managerTaskId, ct);
    [HttpPost("experiences/{experienceId:int}")]
    public Task<IActionResult> ExperienceChat(int experienceId, CancellationToken ct) => Resolve(ChatKinds.Experience, experienceId, ct);
    [HttpPost("groups")]
    public async Task<IActionResult> Group(CreateGroupBody body, CancellationToken ct)
        => StatusCode(201, await mediator.Send(new CreateChatGroup(Actor, body), ct));
    [HttpPatch("{chatId:guid}")]
    public async Task<ChatDto> Rename(Guid chatId, TitleBody body, CancellationToken ct)
    { await mediator.Send(new RenameChat(Actor, chatId, body.Title), ct); return await mediator.Send(new GetChat(Actor, chatId), ct); }
    [HttpPost("{chatId:guid}/members")]
    public async Task<IActionResult> Add(Guid chatId, MembersBody body, CancellationToken ct)
    { await mediator.Send(new AddChatMembers(Actor, chatId, body.AdminIds), ct); return NoContent(); }
    [HttpDelete("{chatId:guid}/members/{adminId:int}")]
    public async Task<IActionResult> Remove(Guid chatId, int adminId, CancellationToken ct)
    { await mediator.Send(new RemoveChatMember(Actor, chatId, adminId), ct); return NoContent(); }
    [HttpPost("{chatId:guid}/leave")]
    public async Task<IActionResult> Leave(Guid chatId, CancellationToken ct)
    { await mediator.Send(new LeaveChat(Actor, chatId), ct); return NoContent(); }
    [HttpPut("{chatId:guid}/owner")]
    public async Task<IActionResult> Owner(Guid chatId, AdminBody body, CancellationToken ct)
    { await mediator.Send(new TransferChat(Actor, chatId, body.AdminId), ct); return NoContent(); }
    [HttpPut("{chatId:guid}/preferences")]
    public async Task<IActionResult> Preferences(Guid chatId, PreferencesBody body, CancellationToken ct)
    { await mediator.Send(new SetChatPreferences(Actor, chatId, body.IsMuted), ct); return NoContent(); }

    [HttpGet("{chatId:guid}/messages")]
    public Task<MessagePage> Messages(Guid chatId, string? beforeSequence, string? afterSequence, int limit = 50, CancellationToken ct = default)
        => mediator.Send(new ListChatMessages(Actor, chatId, beforeSequence, afterSequence, limit), ct);
    [HttpGet("{chatId:guid}/messages/{messageId:guid}")]
    public Task<MessageDto> Message(Guid chatId, Guid messageId, CancellationToken ct) => mediator.Send(new GetChatMessage(Actor, chatId, messageId), ct);
    [HttpPost("{chatId:guid}/messages")]
    public async Task<IActionResult> Send(Guid chatId, SendMessageBody body, CancellationToken ct)
    { var result = await mediator.Send(new SendChatMessage(Actor, chatId, body), ct); return StatusCode(result.Created ? 201 : 200, result.Value); }
    [HttpPatch("{chatId:guid}/messages/{messageId:guid}")]
    public Task<MessageDto> Edit(Guid chatId, Guid messageId, EditMessageBody body, CancellationToken ct)
        => mediator.Send(new EditChatMessage(Actor, chatId, messageId, body), ct);
    [HttpDelete("{chatId:guid}/messages/{messageId:guid}")]
    public async Task<IActionResult> Delete(Guid chatId, Guid messageId, CancellationToken ct)
    { await mediator.Send(new DeleteChatMessage(Actor, chatId, messageId), ct); return NoContent(); }
    [HttpPut("{chatId:guid}/read")]
    public Task<ReadDto> Read(Guid chatId, ReadBody body, CancellationToken ct) => mediator.Send(new MarkChatRead(Actor, chatId, body.LastReadSequence), ct);
    [HttpGet("{chatId:guid}/messages/{messageId:guid}/readers")]
    public Task<Page<MemberDto>> Readers(Guid chatId, Guid messageId, string? cursor, int limit = 50, CancellationToken ct = default)
        => mediator.Send(new ListMessageReaders(Actor, chatId, messageId, cursor, limit), ct);

    [HttpPost("{chatId:guid}/attachments")]
    [RequestSizeLimit(ChatFileService.MaxFileSize + 65536), RequestFormLimits(MultipartBodyLengthLimit = ChatFileService.MaxFileSize + 65536)]
    public async Task<IActionResult> Upload(Guid chatId, IFormFile file, CancellationToken ct)
    {
        await using var stream = file.OpenReadStream();
        return StatusCode(201, await files.UploadAsync(Actor, chatId, file.FileName, file.ContentType, stream, ct));
    }
    [HttpDelete("{chatId:guid}/attachments/{attachmentId:guid}")]
    public async Task<IActionResult> CancelUpload(Guid chatId, Guid attachmentId, CancellationToken ct)
    { await files.CancelAsync(Actor, chatId, attachmentId, ct); return NoContent(); }
    [HttpGet("{chatId:guid}/attachments/{attachmentId:guid}/content")]
    public async Task<IActionResult> Download(Guid chatId, Guid attachmentId, CancellationToken ct)
    {
        var file = await files.DownloadAsync(Actor, chatId, attachmentId, ct);
        Response.Headers.CacheControl = "private, no-store";
        Response.Headers.XContentTypeOptions = "nosniff";
        return File(file.Stream, file.ContentType, file.Name);
    }
}

[ApiController, Authorize, Route("notification-devices"), ServiceFilter(typeof(ChatApiFilter))]
public class NotificationDevicesController(ChatDeviceService devices) : ControllerBase
{
    [HttpPut("{installationId:guid}")]
    public async Task<IActionResult> Register(Guid installationId, RegisterDeviceBody body, CancellationToken ct)
    { await devices.RegisterAsync(ChatIdentity.Actor(User), installationId, body, ct); return NoContent(); }
    [HttpDelete("{installationId:guid}")]
    public async Task<IActionResult> Revoke(Guid installationId, CancellationToken ct)
    { await devices.RevokeAsync(ChatIdentity.Actor(User), installationId, ct); return NoContent(); }
}
