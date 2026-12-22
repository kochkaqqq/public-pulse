using Domain.DTO.Realtime;

namespace Application.Interfaces
{
    public interface IRealtimeNotifier
    {
        Task NotifyEntityChangesAsync(IEnumerable<EntityChangeEvent> changes, CancellationToken cancellationToken = default);
        Task NotifyEntityChangeAsync(EntityChangeEvent change, CancellationToken cancellationToken = default);
    }
}
