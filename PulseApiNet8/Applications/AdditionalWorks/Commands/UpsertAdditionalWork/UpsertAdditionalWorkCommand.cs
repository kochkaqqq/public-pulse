using Domain;
using MediatR;

namespace Application.AdditionalWorks.Commands.UpsertAdditionalWork
{
    public class UpsertAdditionalWorkCommand : IRequest<AdditionalWork>
    {
        public int ExperienceId { get; set; }
        public string Description { get; set; } = string.Empty;
        public string UsedMaterials { get; set; } = string.Empty;
        public bool? IsSignedByHead { get; set; }
        public bool IsSuperAdmin { get; set; }
    }
}
