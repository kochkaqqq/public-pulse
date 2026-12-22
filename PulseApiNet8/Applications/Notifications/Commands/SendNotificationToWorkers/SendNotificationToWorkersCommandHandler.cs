using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Notifications.Commands.SendNotificationToWorkers
{
    public class SendNotificationToWorkersCommandHandler : IRequestHandler<SendNotificationToWorkersCommand>
    {
        private readonly IDbContext _dbContext;
        private readonly IFirebaseNotificationService _notificationService;

        public SendNotificationToWorkersCommandHandler(IDbContext dbContext, IFirebaseNotificationService notificationService)
        {
            _dbContext = dbContext;
            _notificationService = notificationService;
        }

        public async Task Handle(SendNotificationToWorkersCommand request, CancellationToken cancellationToken)
        {
            var workers = await _dbContext.Workers.Where(w => !w.IsArchive)
                .Where(w => request.WorkerIds.Contains(w.WorkerId) && w.FcmToken != null)
                .ToListAsync(cancellationToken);

            var tasks = workers
                .Where(w => !string.IsNullOrEmpty(w.FcmToken))
                .Select(w => _notificationService.SendNotificationAsync(
                    w.FcmToken!,
                    request.Title,
                    request.Body,
                    request.Data,
                    cancellationToken));

            await Task.WhenAll(tasks);
        }
    }
}
