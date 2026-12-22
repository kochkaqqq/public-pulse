using MediatR;

namespace Application.Experiences.Commands.DeleteExperience
{
    public class DeleteExperienceCommand : IRequest<DeleteExperienceResult>
    {
        public int Id { get; set; }
    }

    public class DeleteExperienceResult
    {
        public List<string> S3Keys { get; set; } = new();
    }
}
