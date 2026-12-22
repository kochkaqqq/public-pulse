using Application.AiAssistant.Commands;
using Application.Chats;
using Application.Interfaces;
using Domain.Chats;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.AiAssistant.Queries;

public record GetAssistantRunQuery(ChatActor Actor, Guid ChatId, Guid RunId) : IRequest<AssistantRunDto>;
public sealed class GetAssistantRunHandler(IDbContext db, ChatAccessPolicy access) : IRequestHandler<GetAssistantRunQuery, AssistantRunDto>
{
    public async Task<AssistantRunDto> Handle(GetAssistantRunQuery r, CancellationToken ct)
    {
        var chat = await access.ReadAsync(r.ChatId, r.Actor, ct);
        if (chat.Kind != ChatKinds.Assistant) throw ChatException.Unavailable();
        var run = await db.AssistantRuns.AsNoTracking().SingleOrDefaultAsync(x => x.Id == r.RunId && x.ChatId == r.ChatId, ct)
            ?? throw ChatException.Unavailable();
        return AssistantRunCommandHandlers.Dto(run);
    }
}
