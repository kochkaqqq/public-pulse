namespace Domain.DTO.Experiences
{
    public class ExperienceSelectionDTO
    {
        public int ExperienceId { get; set; }
        public string ClientName { get; set; } = string.Empty;
        public string Date { get; set; } = string.Empty;
        public string RequestTitle { get; set; } = string.Empty;

        public override string ToString()
        {
            return $"{ClientName} - {Date}";
        }
    }
}
