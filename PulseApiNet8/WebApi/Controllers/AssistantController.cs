using Application.AiAssistant;
using Application.AiAssistant.Commands;
using Application.AiAssistant.Queries;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebApi.Models;

namespace WebApi.Controllers;

[ApiController, Authorize, Route("chats"), ServiceFilter(typeof(ChatApiFilter))]
public sealed class AssistantController(IMediator mediator) : ControllerBase
{
    [HttpGet("{chatId:guid}/assistant-runs/{runId:guid}")]
    public Task<AssistantRunDto> Run(Guid chatId, Guid runId, CancellationToken ct)
        => mediator.Send(new GetAssistantRunQuery(ChatIdentity.Actor(User), chatId, runId), ct);

    [HttpPost("{chatId:guid}/assistant-runs/{runId:guid}/retry")]
    public Task<AssistantRunDto> Retry(Guid chatId, Guid runId, CancellationToken ct)
        => mediator.Send(new RetryAssistantRunCommand(ChatIdentity.Actor(User), chatId, runId), ct);

    [HttpGet("assistant/entities/{type}/{id:int}")]
    public Task<AssistantEntity> Entity(string type, int id, CancellationToken ct)
        => mediator.Send(new GetAssistantEntityQuery(ChatIdentity.Actor(User), type, id), ct);
}
