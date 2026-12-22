using Domain.enums;
using System.Text.Json.Serialization;

namespace Domain
{
    public class CheckListTemplateItem
    {
        public int CheckListTemplateItemId { get; set; }
        public int CheckListTemplateId { get; set; }
        [JsonIgnore]
        public CheckListTemplate CheckListTemplate { get; set; } = null!;
        public string Name { get; set; } = string.Empty;
        public CheckListValueType ValueType { get; set; }
    }
}