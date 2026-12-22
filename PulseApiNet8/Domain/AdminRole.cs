using System.Text.Json.Serialization;

namespace Domain
{
    public class AdminRole
    {
        public int AdminId { get; set; }
        public Admin Admin { get; set; } = null!;

        public int RoleId { get; set; }
        public Role Role { get; set; } = null!;
    }
}
