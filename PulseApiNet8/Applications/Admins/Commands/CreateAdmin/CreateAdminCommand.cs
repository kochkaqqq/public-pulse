using MediatR;

namespace Application.Admins.Commands.CreateAdmin
{
    public class CreateAdminCommand : IRequest<int>
    {
        public string Login { get; set; } = string.Empty;
        public string Password { get; set; } = string.Empty;
        public List<int> RoleIds { get; set; } = new();
    }
}
