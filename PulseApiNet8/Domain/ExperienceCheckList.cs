using System.Text.Json.Serialization;

namespace Domain
{
    public class ExperienceCheckList
    {
        public int CheckListId { get; set; }
        public int ExperienceId { get; set; }
        [JsonIgnore]
        public Experience Experience { get; set; } = null!;
        public int EquipmentWorkedCount { get; set; } = 0;
        public List<string> EquipmentNames { get; set; } = new();
        public List<ExperienceCheckListItem> Items { get; set; } = new();
    }
}