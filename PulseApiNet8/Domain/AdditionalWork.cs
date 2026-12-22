using Domain.Interfaces;

namespace Domain
{
    public class AdditionalWork
    {
        public int AdditionalWorkId { get; set; }
        public int ExperienceId { get; set; }
        public Experience Experience { get; set; } = null!;
        public string Description { get; set; } = string.Empty;     // Описание работ
        public string UsedMaterials { get; set; } = string.Empty;   // Использованные материалы
        public bool IsSignedByHead { get; set; } = false;           // Подпись руководителя
    }
}
