using Application.Interfaces;
using Domain.DTO.Auth;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Admins.Commands.Login
{
    public class LoginCommandHandler : IRequestHandler<LoginCommand, LoginResponse>
    {
        private readonly IDbContext _context;
        private readonly IPasswordHasher _passwordHasher;
        private readonly ITokenService _tokenService;

        public LoginCommandHandler(IDbContext context, IPasswordHasher passwordHasher, ITokenService tokenService)
        {
            _context = context;
            _passwordHasher = passwordHasher;
            _tokenService = tokenService;
        }

        public async Task<LoginResponse> Handle(LoginCommand request, CancellationToken cancellationToken)
        {
            var admin = await _context.Admins
                .Include(a => a.AdminRoles)
                    .ThenInclude(ar => ar.Role)
                .FirstOrDefaultAsync(a => a.Login == request.Login && a.IsActive, cancellationToken)
                ?? throw new UnauthorizedAccessException("Invalid login or password");

            if (await _context.Workers.AnyAsync(w => w.AdminId == admin.AdminId && w.IsArchive, cancellationToken)
                || await _context.Managers.AnyAsync(m => m.AdminId == admin.AdminId && m.IsArchive, cancellationToken))
                throw new UnauthorizedAccessException("Учётная запись отключена");

            if (!_passwordHasher.Verify(request.Password, admin.PasswordHash))
                throw new UnauthorizedAccessException("Invalid login or password");

            var roles = admin.AdminRoles.Select(ar => ar.Role.Name).ToList();

            var accessToken = _tokenService.GenerateAccessToken(admin.AdminId, admin.Login, roles, admin.SessionVersion);
            var refreshToken = _tokenService.GenerateRefreshToken();

            var refreshTokenEntity = new Domain.RefreshToken
            {
                AdminId = admin.AdminId,
                Token = refreshToken,
                ExpiresAt = DateTime.UtcNow.AddDays(7)
            };

            _context.RefreshTokens.Add(refreshTokenEntity);
            await _context.SaveChangesAsync(cancellationToken);

            return new LoginResponse
            {
                AccessToken = accessToken,
                RefreshToken = refreshToken
            };
        }
    }
}
