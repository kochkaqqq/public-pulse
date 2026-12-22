using Application.Chats;
using Application.Interfaces;
using Domain.Chats;
using FirebaseAdmin.Messaging;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using WebApi.Hubs;

namespace WebApi.Services;

public sealed class ChatEventPublisher(IDbContext db, ChatAccessPolicy access, IHubContext<PulseHub> hub,
    ChatForegroundRegistry foreground, IOptions<ChatOptions> options, IHostApplicationLifetime lifetime,
    ILogger<ChatEventPublisher> logger, IFirebaseNotificationService firebase) : IChatEventPublisher
{
    public async Task PublishAsync(ChatChange change)
    {
        if (!options.Value.DeliveryEnabled) return;
        using var budget = CancellationTokenSource.CreateLinkedTokenSource(lifetime.ApplicationStopping);
        budget.CancelAfter(TimeSpan.FromSeconds(Math.Clamp(options.Value.DeliveryTimeoutSeconds, 1, 30)));
        try
        {
            var ct = budget.Token;
            var chat = await db.Chats.AsNoTracking().SingleOrDefaultAsync(c => c.Id == change.ChatId, ct);
            if (chat == null) return;
            var current = await access.RecipientIds(chat).ToArrayAsync(ct);
            var requestedAccessTargets = change.AccessRecipients ?? Array.Empty<int>();
            var accessTargets = requestedAccessTargets.Count == 0 ? Array.Empty<int>()
                : await access.ActiveAccounts.Where(a => requestedAccessTargets.Contains(a.AdminId)).Select(a => a.AdminId).ToArrayAsync(ct);
            var actorOnly = change.Reason == "preferencesChanged";
            var targets = change.Reason == "accessChanged" ? accessTargets
                : actorOnly ? current.Where(id => id == change.ActorAdminId).ToArray() : current;
            var notifications = new List<Func<Task>>();
            var evt = new ChatEvent(Guid.NewGuid(), chat.Id, chat.Revision.ToString(System.Globalization.CultureInfo.InvariantCulture),
                change.Reason, change.MessageId);
            var eventName = change.Reason == "readChanged" ? "ChatReadChanged" : "ChatChanged";
            foreach (var id in targets)
            {
                if (change.Reason == "accessChanged")
                    notifications.Add(() => hub.Clients.Group(PulseHub.UserGroup(id)).SendAsync("ChatAccessChanged", evt with { HasAccess = current.Contains(id) }, ct));
                else notifications.Add(() => hub.Clients.Group(PulseHub.UserGroup(id)).SendAsync(eventName, evt, ct));
            }
            if (change.Reason != "accessChanged")
                foreach (var id in accessTargets)
                    notifications.Add(() => hub.Clients.Group(PulseHub.UserGroup(id)).SendAsync("ChatAccessChanged", evt with { HasAccess = current.Contains(id) }, ct));
            // Read all database state before parallel network calls: DbContext is not thread-safe.
            if (change.Reason == "messageCreated" && change.MessageId.HasValue)
            {
                var message = await db.ChatMessages.AsNoTracking().SingleOrDefaultAsync(m => m.Id == change.MessageId && m.DeletedAt == null, ct);
                if (message != null)
                {
                    var devices = await db.NotificationDevices.AsNoTracking().Where(d => d.IsEnabled && current.Contains(d.AdminId)
                        && d.AdminId != message.AuthorAdminId && !db.ChatMembers.Any(m => m.ChatId == chat.Id && m.AdminId == d.AdminId && m.IsMuted)).ToArrayAsync(ct);
                    var names = await access.NamesAsync(message.AuthorAdminId.HasValue ? new[] { message.AuthorAdminId.Value } : Array.Empty<int>(), ct);
                    var title = message.AuthorAdminId.HasValue ? names.GetValueOrDefault(message.AuthorAdminId.Value, "Новое сообщение") : "ИИ-помощник";
                    var fileType = await db.ChatAttachments.Where(f => f.MessageId == message.Id && f.State == AttachmentStates.Attached)
                        .OrderBy(f => f.Id).Select(f => f.ContentType).FirstOrDefaultAsync(ct);
                    var body = string.IsNullOrWhiteSpace(message.Text) ? fileType?.StartsWith("image/", StringComparison.Ordinal) == true ? "Фото" : "Документ"
                        : string.Concat(message.Text.EnumerateRunes().Take(160).Select(r => r.ToString()));
                    foreach (var device in devices.Where(d => !foreground.IsActive(d.AdminId, d.InstallationId, chat.Id)))
                        notifications.Add(() => SendPushAsync(device, title, body, evt, ct));
                }
            }
            await Parallel.ForEachAsync(notifications, new ParallelOptions { MaxDegreeOfParallelism = 8, CancellationToken = ct },
                async (send, _) => {
                    try { await send(); }
                    catch (Exception e) { logger.LogWarning("Chat notification failed for {ChatId}: {Code}", change.ChatId, e.GetType().Name); }
                });
        }
        catch (Exception e) { logger.LogWarning("Chat publication failed for {ChatId}: {Code}", change.ChatId, e.GetType().Name); }
        finally
        {
            try { await DisableInvalidDevicesAsync(budget.Token); }
            catch (Exception e) { logger.LogWarning("Chat device cleanup failed: {Code}", e.GetType().Name); }
        }
    }

    private async Task SendPushAsync(NotificationDevice device, string title, string body, ChatEvent evt, CancellationToken ct)
    {
        try
        {
            await firebase.SendNotificationAsync(device.Token, title, body,
                new Dictionary<string, string> { ["chatId"] = evt.ChatId.ToString(), ["messageId"] = evt.MessageId.ToString()!, ["eventId"] = evt.EventId.ToString() }, ct);
        }
        catch (FirebaseMessagingException e) when (e.MessagingErrorCode == MessagingErrorCode.Unregistered)
        {
            // Collect failures during parallel network calls; update DB sequentially afterwards.
            logger.LogWarning("Chat push token unregistered for device {DeviceId}", device.Id);
            invalidDevices.Enqueue((device.Id, device.Token));
        }
    }

    private readonly System.Collections.Concurrent.ConcurrentQueue<(Guid Id, string Token)> invalidDevices = new();
    private async Task DisableInvalidDevicesAsync(CancellationToken ct)
    {
        while (invalidDevices.TryDequeue(out var device))
            await db.NotificationDevices.Where(d => d.Id == device.Id && d.Token == device.Token)
                .ExecuteUpdateAsync(s => s.SetProperty(d => d.IsEnabled, false), ct);
    }
}
