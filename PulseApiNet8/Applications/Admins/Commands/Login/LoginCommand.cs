using Domain.DTO.Auth;
using MediatR;

namespace Application.Admins.Commands.Login
{
    public class LoginCommand : IRequest<LoginResponse>
    {
        public string Login { get; set; } = string.Empty;
        public string Password { get; set; } = string.Empty;
    }
}
