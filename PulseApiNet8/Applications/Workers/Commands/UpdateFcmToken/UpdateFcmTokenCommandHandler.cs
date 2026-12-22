using MediatR;
using Application.Interfaces;
using Application.Exceptions;
using Domain;
using Microsoft.EntityFrameworkCore;

namespace Application.Workers.Commands.UpdateFcmToken
{
    public class UpdateFcmTokenCommandHandler : IRequestHandler<UpdateFcmTokenCommand>
    {
        private readonly IDbContext _dbContext;

        public UpdateFcmTokenCommandHandler(IDbContext dbContext) => _dbContext = dbContext;

        public async Task Handle(UpdateFcmTokenCommand request, CancellationToken cancellationToken)
        {
            var worker = await _dbContext.Workers.Where(w => !w.IsArchive)
                .FirstOrDefaultAsync(w => w.WorkerId == request.WorkerId, cancellationToken)
                ?? throw new NotFoundException(nameof(Worker), request.WorkerId.ToString());

            worker.FcmToken = request.FcmToken;
            await _dbContext.SaveChangesAsync(cancellationToken);
        }
    }
}
