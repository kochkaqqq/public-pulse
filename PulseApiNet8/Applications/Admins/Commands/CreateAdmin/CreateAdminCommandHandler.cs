using Application.Interfaces;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Admins.Commands.CreateAdmin
{
    public class CreateAdminCommandHandler : IRequestHandler<CreateAdminCommand, int>
    {
        private readonly IDbContext _context;
        private readonly IPasswordHasher _passwordHasher;

        public CreateAdminCommandHandler(IDbContext context, IPasswordHasher passwordHasher)
        {
            _context = context;
            _passwordHasher = passwordHasher;
        }

        public async Task<int> Handle(CreateAdminCommand request, CancellationToken cancellationToken)
        {
            var existing = await _context.Admins
                .AnyAsync(a => a.Login == request.Login, cancellationToken);

            if (existing)
                throw new InvalidOperationException("Admin with this login already exists");

            var admin = new Domain.Admin
            {
                Login = request.Login,
                PasswordHash = _passwordHasher.Hash(request.Password),
                IsActive = true,
                CreatedAt = DateTime.UtcNow
            };

            if (request.RoleIds.Count != 0)
            {
                var roles = await _context.Roles
                    .Where(r => request.RoleIds.Contains(r.RoleId))
                    .ToListAsync(cancellationToken);

                foreach (var role in roles)
                {
                    admin.AdminRoles.Add(new Domain.AdminRole
                    {
                        Admin = admin,
                        Role = role
                    });
                }
            }

            _context.Admins.Add(admin);
            await _context.SaveChangesAsync(cancellationToken);

            return admin.AdminId;
        }
    }
}
