using Application.Interfaces;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Application.Exceptions;
using Domain;

namespace Application.Managers.Commands.UpdateManager
{
    public class UpdateManagerCommandHandler : IRequestHandler<UpdateManagerCommand, Manager>
    {
        private readonly IDbContext _dbContext;

        public UpdateManagerCommandHandler(IDbContext dbContext) => _dbContext = dbContext;

        public async Task<Manager> Handle(UpdateManagerCommand request, CancellationToken cancellationToken)
        {
            var manager = await _dbContext.Managers.FirstOrDefaultAsync(entity => entity.ManagerId == request.Id, cancellationToken) ?? 
                throw new NotFoundException(nameof(Manager), request.Id.ToString());

            await Application.Accounts.AccountRules.EnsureEditableAsync(_dbContext, manager.AdminId, manager.IsArchive, cancellationToken);
            Application.Accounts.AccountRules.ValidateProfile(request.Name ?? manager.Name, request.Description ?? manager.Description);

            if (request.Name != null)
			    manager.Name = request.Name.Trim();

            if (request.Description != null)
                manager.Description = request.Description;

            await _dbContext.SaveChangesAsync(cancellationToken);

            return manager;
        }
    }
}
