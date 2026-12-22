using Application.Interfaces;
using Domain;
using Domain.DTO;
using Domain.DTO.Auth;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Workers.Commands.LoginWorker
{
    public class LoginWorkerCommandHandler : IRequestHandler<LoginWorkerCommand, WorkerLoginResponse>
    {
        private readonly IDbContext _context;
        private readonly IPasswordHasher _passwordHasher;
        private readonly ITokenService _tokenService;

        public LoginWorkerCommandHandler(IDbContext context, IPasswordHasher passwordHasher, ITokenService tokenService)
        {
            _context = context;
            _passwordHasher = passwordHasher;
            _tokenService = tokenService;
        }

        public async Task<WorkerLoginResponse> Handle(LoginWorkerCommand request, CancellationToken cancellationToken)
        {
            await using var chatTransaction = await Application.Chats.ChatMutation.BeginAsync(_context, cancellationToken);
            var worker = await _context.Workers.Where(w => !w.IsArchive)
                .Include(w => w.Admin)
                    .ThenInclude(a => a!.AdminRoles)
                        .ThenInclude(ar => ar.Role)
                .FirstOrDefaultAsync(w => w.ApiKey == request.ApiKey, cancellationToken)
                ?? throw new UnauthorizedAccessException("Invalid API key");

            var admin = await EnsureWorkerAccountAsync(worker, cancellationToken);

            var roles = admin.AdminRoles.Select(ar => ar.Role.Name).Distinct().ToList();
            if (roles.Count == 0)
                roles.Add("Worker");

            var accessToken = _tokenService.GenerateAccessToken(admin.AdminId, admin.Login, roles, admin.SessionVersion);
            var refreshToken = _tokenService.GenerateRefreshToken();

            _context.RefreshTokens.Add(new RefreshToken
            {
                AdminId = admin.AdminId,
                Token = refreshToken,
                ExpiresAt = DateTime.UtcNow.AddDays(7)
            });
            await _context.SaveChangesAsync(cancellationToken);

            await chatTransaction.CommitAsync(cancellationToken);

            return new WorkerLoginResponse
            {
                AccessToken = accessToken,
                RefreshToken = refreshToken,
                Worker = new WorkerDTO { Id = worker.WorkerId, Name = worker.Name }
            };
        }

        /// <summary>Returns the linked Admin account, creating it lazily on first login.</summary>
        private async Task<Admin> EnsureWorkerAccountAsync(Worker worker, CancellationToken cancellationToken)
        {
            if (worker.AdminId.HasValue && worker.Admin != null)
            {
                if (!worker.Admin.IsActive)
                    throw new UnauthorizedAccessException("Учётная запись сотрудника отключена");
                return worker.Admin;
            }

            var workerRole = await _context.Roles.FirstOrDefaultAsync(r => r.Name == "Worker", cancellationToken);
            if (workerRole == null)
            {
                workerRole = new Role { Name = "Worker", Description = "Полевой сотрудник" };
                _context.Roles.Add(workerRole);
                await _context.SaveChangesAsync(cancellationToken);
            }

            var randomPassword = Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32));
            var admin = new Admin
            {
                Login = $"worker_{worker.WorkerId}",
                PasswordHash = _passwordHasher.Hash(randomPassword),
                IsActive = true,
                CreatedAt = DateTime.UtcNow
            };
            admin.AdminRoles.Add(new AdminRole { Admin = admin, Role = workerRole });

            _context.Admins.Add(admin);
            await _context.SaveChangesAsync(cancellationToken);

            worker.AdminId = admin.AdminId;
            await _context.SaveChangesAsync(cancellationToken);

            return admin;
        }
    }
}
