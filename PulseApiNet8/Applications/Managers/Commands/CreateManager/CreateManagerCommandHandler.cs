using Application.Accounts;
using Application.Interfaces;
using Domain;
using MediatR;

namespace Application.Managers.Commands.CreateManager
{
    public class CreateManagerCommandHandler : IRequestHandler<CreateManagerCommand, Manager>
    {
        private readonly IDbContext _dbContext;
        private readonly AccountService _accounts;

        public CreateManagerCommandHandler(IDbContext dbContext, AccountService accounts) { _dbContext = dbContext; _accounts = accounts; }

        public async Task<Manager> Handle(CreateManagerCommand request, CancellationToken cancellationToken)
        {
            AccountRules.ValidateProfile(request.Name, request.Description);
            var admin = await _accounts.BuildManagerLoginAsync(request.Login, request.Password, cancellationToken);
            var manager = new Manager()
            {
                Admin = admin,
                Name = request.Name.Trim(),
                Description = request.Description,
                ApiKey = Guid.NewGuid().ToString()
            };

            await _dbContext.Managers.AddAsync(manager, cancellationToken);
            await _dbContext.SaveChangesAsync(cancellationToken);

            return manager;
        }
    }
}
