using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Application.Chats;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using WebApi.Services;

namespace WebApi.Hubs
{
    [Authorize]
    public class PulseHub(WebApi.Services.AccountSessionRegistry sessions, Application.Interfaces.IDbContext db,
        ChatAccessPolicy? chatAccess = null, ChatForegroundRegistry? foreground = null, IOptions<ChatOptions>? chatOptions = null) : Hub<IPulseHubClient>
    {
        public const string ManagerEventsGroup = "pulse:manager-events";
        public const string WorkerEventsGroup = "pulse:worker-events";
        public static string UserGroup(int adminId) => $"pulse:user:{adminId}";

        public override async Task OnConnectedAsync()
        {
            if (!await WebApi.Services.AccountTokenValidation.IsValidAsync(db, Context.User, Context.ConnectionAborted))
            { Context.Abort(); return; }
            var adminId = int.Parse(Context.User!.FindFirst("adminId")!.Value);
            sessions.Add(Context.ConnectionId, adminId, Context.Abort);
            // Close the race between authentication and connection registration.
            if (!await WebApi.Services.AccountTokenValidation.IsValidAsync(db, Context.User, Context.ConnectionAborted))
            { sessions.Remove(Context.ConnectionId); Context.Abort(); return; }
            if (Context.User.IsInRole("Admin") || Context.User.IsInRole("SuperAdmin"))
                await Groups.AddToGroupAsync(Context.ConnectionId, ManagerEventsGroup, Context.ConnectionAborted);
            else if (Context.User.IsInRole("Worker"))
                await Groups.AddToGroupAsync(Context.ConnectionId, WorkerEventsGroup, Context.ConnectionAborted);
            if (chatOptions?.Value.Enabled == true)
                await Groups.AddToGroupAsync(Context.ConnectionId, UserGroup(adminId), Context.ConnectionAborted);
            await base.OnConnectedAsync();
        }

        public override async Task OnDisconnectedAsync(Exception? exception)
        {
            sessions.Remove(Context.ConnectionId);
            foreground?.Remove(Context.ConnectionId);
            await base.OnDisconnectedAsync(exception);
        }

        public async Task SetActiveChat(Guid installationId, Guid? chatId)
        {
            if (chatOptions?.Value.Enabled != true || chatAccess == null || foreground == null) throw new HubException("chat_disabled");
            if (!await AccountTokenValidation.IsValidAsync(db, Context.User, Context.ConnectionAborted))
            { Context.Abort(); throw new HubException("session_invalid"); }
            var adminId = int.Parse(Context.User!.FindFirst("adminId")!.Value);
            if (!await db.NotificationDevices.AnyAsync(d => d.InstallationId == installationId && d.AdminId == adminId && d.IsEnabled, Context.ConnectionAborted))
                throw new HubException("resource_unavailable");
            if (chatId.HasValue && !await chatAccess.Accessible(adminId).AnyAsync(c => c.Id == chatId.Value, Context.ConnectionAborted))
                throw new HubException("resource_unavailable");
            foreground.Set(Context.ConnectionId, adminId, installationId, chatId, chatOptions.Value.ForegroundTtlSeconds);
        }
    }
}
