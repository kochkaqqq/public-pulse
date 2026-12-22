namespace Domain
{
    public class CheckListTemplate
    {
        public int CheckListTemplateId { get; set; }
        public string Name { get; set; } = string.Empty;
        public List<CheckListTemplateItem> Items { get; set; } = new();
    }
}