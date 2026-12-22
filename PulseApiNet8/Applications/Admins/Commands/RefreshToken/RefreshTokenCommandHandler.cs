using Application.Interfaces;
using Domain.DTO.Auth;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Admins.Commands.RefreshToken
{
    public class RefreshTokenCommandHandler : IRequestHandler<RefreshTokenCommand, LoginResponse>
    {
        private readonly IDbContext _context;
        private readonly ITokenService _tokenService;

        public RefreshTokenCommandHandler(IDbContext context, ITokenService tokenService)
        {
            _context = context;
            _tokenService = tokenService;
        }

        public async Task<LoginResponse> Handle(RefreshTokenCommand request, CancellationToken cancellationToken)
        {
            var principal = _tokenService.GetPrincipalFromExpiredToken(request.AccessToken);
            var adminIdClaim = principal?.Claims.FirstOrDefault(c => c.Type == "adminId")?.Value;

            if (adminIdClaim is null || !int.TryParse(adminIdClaim, out var adminId))
                throw new UnauthorizedAccessException("Invalid access token");

            var storedToken = await _context.RefreshTokens
                .FirstOrDefaultAsync(rt => rt.Token == request.RefreshToken && rt.AdminId == adminId && !rt.IsRevoked && rt.ExpiresAt > DateTime.UtcNow, cancellationToken)
                ?? throw new UnauthorizedAccessException("Invalid or expired refresh token");

            storedToken.IsRevoked = true;
            storedToken.RevokedAt = DateTime.UtcNow;

            var admin = await _context.Admins
                .Include(a => a.AdminRoles)
                    .ThenInclude(ar => ar.Role)
                .FirstAsync(a => a.AdminId == adminId, cancellationToken);

            var versionClaim = principal!.FindFirst("sessionVersion")?.Value;
            var version = versionClaim == null ? 0 : int.TryParse(versionClaim, out var parsed) ? parsed : -1;
            if (!admin.IsActive || admin.SessionVersion != version
                || await _context.Workers.AnyAsync(w => w.AdminId == adminId && w.IsArchive, cancellationToken)
                || await _context.Managers.AnyAsync(m => m.AdminId == adminId && m.IsArchive, cancellationToken))
                throw new UnauthorizedAccessException("Учётная запись отключена или сеанс завершён");

            var roles = admin.AdminRoles.Select(ar => ar.Role.Name).ToList();

            var newAccessToken = _tokenService.GenerateAccessToken(admin.AdminId, admin.Login, roles, admin.SessionVersion);
            var newRefreshToken = _tokenService.GenerateRefreshToken();

            var newRefreshTokenEntity = new Domain.RefreshToken
            {
                AdminId = admin.AdminId,
                Token = newRefreshToken,
                ExpiresAt = DateTime.UtcNow.AddDays(7)
            };

            _context.RefreshTokens.Add(newRefreshTokenEntity);
            await _context.SaveChangesAsync(cancellationToken);

            return new LoginResponse
            {
                AccessToken = newAccessToken,
                RefreshToken = newRefreshToken
            };
        }
    }
}
