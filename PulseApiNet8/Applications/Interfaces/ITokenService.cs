using System.Security.Claims;

namespace Application.Interfaces
{
    public interface ITokenService
    {
        string GenerateAccessToken(int adminId, string login, IEnumerable<string> roles, int sessionVersion = 0);
        string GenerateRefreshToken();
        ClaimsPrincipal? GetPrincipalFromExpiredToken(string token);
    }
}
