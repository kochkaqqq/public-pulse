namespace Domain.DTO.Auth
{
    public class CreateAdminRequest
    {
        public string Login { get; set; } = string.Empty;
        public string Password { get; set; } = string.Empty;
        public List<int> RoleIds { get; set; } = new();
    }
}
