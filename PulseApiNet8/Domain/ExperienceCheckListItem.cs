using Domain.enums;
using System.Text.Json.Serialization;

namespace Domain
{
    public class ExperienceCheckListItem
    {
        public int CheckListItemId { get; set; }
        public int CheckListId { get; set; }
        [JsonIgnore]
        public ExperienceCheckList CheckList { get; set; } = null!;
        public string Name { get; set; } = string.Empty;
        public CheckListValueType ValueType { get; set; }
        public string? Value { get; set; }
        public string? Notes { get; set; }
        public List<string?> EquipmentValues { get; set; } = new();
    }
}