using Application.Interfaces;
using Domain.DTO.Realtime;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.SignalR;
using WebApi.Hubs;

namespace WebApi.Services
{
    public class RealtimeNotifier : IRealtimeNotifier
    {
        private readonly IHubContext<PulseHub, IPulseHubClient> _hubContext;
        private readonly IHttpContextAccessor _httpContextAccessor;
        private readonly ILogger<RealtimeNotifier> _logger;

        public RealtimeNotifier(IHubContext<PulseHub, IPulseHubClient> hubContext, IHttpContextAccessor httpContextAccessor, ILogger<RealtimeNotifier> logger)
        {
            _hubContext = hubContext;
            _httpContextAccessor = httpContextAccessor;
            _logger = logger;
        }

        public async Task NotifyEntityChangesAsync(IEnumerable<EntityChangeEvent> changes, CancellationToken cancellationToken = default)
        {
            var connectionId = GetInitiatorConnectionId();
            foreach (var change in changes)
            {
                if (string.IsNullOrEmpty(change.InitiatorConnectionId))
                {
                    change.InitiatorConnectionId = connectionId;
                }
                await NotifyEntityChangeAsync(change, cancellationToken);
            }
        }

        public async Task NotifyEntityChangeAsync(EntityChangeEvent change, CancellationToken cancellationToken = default)
        {
            try
            {
                if (string.IsNullOrEmpty(change.InitiatorConnectionId))
                {
                    change.InitiatorConnectionId = GetInitiatorConnectionId();
                }
                await _hubContext.Clients.Group(PulseHub.ManagerEventsGroup).ReceiveEntityChange(change);
                var workerFamily = change.EntityType switch
                {
                    "clients" or "requests" or "experiences" or "reports" or "workers" => change.EntityType,
                    "additional_works" => "experiences",
                    _ => null
                };
                if (workerFamily != null)
                {
                    // Mobile clients need only an invalidation signal. Identifiers,
                    // dates and initiator metadata stay in the manager stream.
                    await _hubContext.Clients.Group(PulseHub.WorkerEventsGroup).ReceiveEntityChange(new EntityChangeEvent
                    {
                        EntityType = workerFamily,
                        Action = "updated"
                    });
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to send SignalR entity change event for {EntityType} #{EntityId}", change.EntityType, change.EntityId);
            }
        }

        private string? GetInitiatorConnectionId()
        {
            try
            {
                var httpContext = _httpContextAccessor.HttpContext;
                if (httpContext != null && httpContext.Request.Headers.TryGetValue("X-SignalR-Connection-Id", out var val))
                {
                    return val.ToString();
                }
            }
            catch
            {
            }
            return null;
        }
    }
}
