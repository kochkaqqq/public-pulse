using MediatR;

namespace Application.AdditionalWorks.Commands.DeleteAdditionalWork
{
    public class DeleteAdditionalWorkCommand : IRequest
    {
        public int ExperienceId { get; set; }
        public bool IsSuperAdmin { get; set; }
    }
}
