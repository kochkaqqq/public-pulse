using Application.Exceptions;
using Application.Interfaces;
using MediatR;
using Microsoft.EntityFrameworkCore;
using System.Threading;
using System.Threading.Tasks;

namespace Application.ManagerTasks.Commands.DeleteManagerTask
{
    public class DeleteManagerTaskCommandHandler : IRequestHandler<DeleteManagerTaskCommand, Unit>
    {
        private readonly IDbContext _dbContext;

        public DeleteManagerTaskCommandHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<Unit> Handle(DeleteManagerTaskCommand request, CancellationToken cancellationToken)
        {
            var task = await _dbContext.ManagerTasks
                .FirstOrDefaultAsync(t => t.ManagerTaskId == request.ManagerTaskId, cancellationToken);

            if (task == null)
            {
                throw new NotFoundException("ManagerTask", request.ManagerTaskId.ToString());
            }

            if (!request.IsSuperAdmin)
            {
                var currentManager = await _dbContext.Managers
                    .FirstOrDefaultAsync(m => m.AdminId == request.CurrentAdminId, cancellationToken);
                var currentManagerId = currentManager?.ManagerId ?? request.CurrentAdminId;

                if (task.CreatorManagerId != currentManagerId)
                {
                    throw new NoAccessException("Удалять задачу может только её создатель или главный менеджер.");
                }
            }

            task.IsArchive = true;
            await _dbContext.SaveChangesAsync(cancellationToken);

            return Unit.Value;
        }
    }
}
