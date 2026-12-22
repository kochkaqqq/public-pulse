using Domain;
using Domain.enums;
using MediatR;
using System.ComponentModel.DataAnnotations;
using static Domain.Experience;

namespace Application.Experiences.Commands.CreateExperience
{
    public class CreateExperienceCommand : IRequest<Experience>
    {
        public int? RequestId { get; set; } = null!;
        public IEnumerable<int> WorkersId { get; set; } = null!;
        public DateTime Date { get; set; }
        public bool Garant { get; set; }
        public bool IsSubcontractWork { get; set; }
        public string? WorkPlan { get; set; } = string.Empty;
        [EnumDataType(typeof(ExperienceDifficultyType))]
        public ExperienceDifficultyType? DifficultyType { get; set; }
        public string? DoneWork { get; set; } = string.Empty;
		public string? UsedMaterials { get; set; } = string.Empty;
		public bool IsWorkDone { get; set; } = false;
		public string? RemainWork { get; set; } = string.Empty;
		public bool IsWorkPlaceClean { get; set; }
		public bool IsTaskAccepted { get; set; }
		public DateTime? TimeStart { get; set; }
        public DateTime? TimeEnd { get; set; }
        
    }
}
