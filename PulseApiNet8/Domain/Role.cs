using System.Text.Json.Serialization;

namespace Domain
{
    public class Role
    {
        public int RoleId { get; set; }
        public string Name { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;

        [JsonIgnore]
        public ICollection<AdminRole> AdminRoles { get; set; } = new List<AdminRole>();
    }
}
