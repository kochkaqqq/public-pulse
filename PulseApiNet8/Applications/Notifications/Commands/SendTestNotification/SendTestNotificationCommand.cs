using MediatR;

namespace Application.Notifications.Commands.SendTestNotification
{
    public class SendTestNotificationCommand : IRequest
    {
        public int WorkerId { get; set; }
    }
}
