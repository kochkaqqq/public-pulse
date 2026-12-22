using MediatR;

namespace Application.Notifications.Commands.SendNotificationToWorkers
{
    public class SendNotificationToWorkersCommand : IRequest
    {
        public int[] WorkerIds { get; set; } = null!;
        public string Title { get; set; } = null!;
        public string Body { get; set; } = null!;
        public Dictionary<string, string>? Data { get; set; }
    }
}
