using Application.Chats;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Options;

namespace WebApi.Models;

public class ChatApiFilter(IOptions<ChatOptions> options) : IAsyncActionFilter, IExceptionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        if (!options.Value.Enabled)
        {
            context.Result = Problem(503, "chat_disabled", "Чаты временно недоступны.", context.HttpContext.TraceIdentifier);
            return;
        }
        await next();
    }
    public void OnException(ExceptionContext context)
    {
        if (context.Exception is not ChatException error) return;
        context.Result = Problem(error.Status, error.Code, error.Message, context.HttpContext.TraceIdentifier);
        context.ExceptionHandled = true;
    }
    private static ObjectResult Problem(int status, string code, string message, string traceId)
    {
        var problem = new ProblemDetails { Status = status, Title = code, Detail = message };
        problem.Extensions["code"] = code; problem.Extensions["traceId"] = traceId;
        return new ObjectResult(problem) { StatusCode = status };
    }
}

public static class ChatIdentity
{
    public static ChatActor Actor(System.Security.Claims.ClaimsPrincipal user)
    {
        var versionClaim = user.FindFirst("sessionVersion")?.Value;
        if (!int.TryParse(user.FindFirst("adminId")?.Value, out var adminId)
            || (versionClaim != null && !int.TryParse(versionClaim, out _)))
            throw new ChatException(401, "session_invalid", "Сеанс завершён.");
        return new(adminId, versionClaim == null ? 0 : int.Parse(versionClaim));
    }
}
