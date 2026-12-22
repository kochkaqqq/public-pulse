using Domain.DTO.Realtime;

namespace WebApi.Hubs
{
    public interface IPulseHubClient
    {
        Task ReceiveEntityChange(EntityChangeEvent changeEvent);
    }
}
