using Application.Exceptions;
using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Notifications.Commands.SendTestNotification
{
    public class SendTestNotificationCommandHandler : IRequestHandler<SendTestNotificationCommand>
    {
        private readonly IDbContext _dbContext;
        private readonly IFirebaseNotificationService _notificationService;

        public SendTestNotificationCommandHandler(IDbContext dbContext, IFirebaseNotificationService notificationService)
        {
            _dbContext = dbContext;
            _notificationService = notificationService;
        }

        public async Task Handle(SendTestNotificationCommand request, CancellationToken cancellationToken)
        {
            var worker = await _dbContext.Workers.Where(w => !w.IsArchive)
                .FirstOrDefaultAsync(w => w.WorkerId == request.WorkerId, cancellationToken)
                ?? throw new NotFoundException(nameof(Worker), request.WorkerId.ToString());

            if (string.IsNullOrEmpty(worker.FcmToken))
                throw new Exception("Worker has no FCM token registered");

            await _notificationService.SendNotificationAsync(
                worker.FcmToken, "", "",
                new Dictionary<string, string>
                {
                    ["title"] = "Pulse",
                    ["body"] = "Ваш отчет возвращен на доработку",
                    ["route"] = "/reports",
                    ["icon"] = "ic_notification"
                });
        }
    }
}
