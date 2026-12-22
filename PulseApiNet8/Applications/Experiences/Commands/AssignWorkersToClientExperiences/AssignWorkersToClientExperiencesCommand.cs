using MediatR;

namespace Application.Experiences.Commands.AssignWorkersToClientExperiences
{
    public class AssignWorkersToClientExperiencesCommand : IRequest<bool>
    {
        public int ClientId { get; set; }
        public bool AllClient { get; set; }
        public bool AllChildren { get; set; }
        public IEnumerable<int> WorkerIds { get; set; } = new List<int>();
        public DateTime? DateFrom { get; set; }
        public DateTime? DateTo { get; set; }
    }
}
