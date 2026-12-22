using Application.Interfaces;
using MediatR;

namespace Application.Notifications.Commands.SendNotification
{
    public class SendNotificationCommandHandler : IRequestHandler<SendNotificationCommand>
    {
        private readonly IFirebaseNotificationService _notificationService;

        public SendNotificationCommandHandler(IFirebaseNotificationService notificationService)
        {
            _notificationService = notificationService;
        }

        public async Task Handle(SendNotificationCommand request, CancellationToken cancellationToken)
        {
            await _notificationService.SendNotificationAsync(
                request.Token,
                request.Title,
                request.Body,
                request.Data,
                cancellationToken);
        }
    }
}
