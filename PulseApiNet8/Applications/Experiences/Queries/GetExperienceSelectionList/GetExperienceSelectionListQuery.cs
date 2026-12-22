using Domain.DTO.Experiences;
using MediatR;

namespace Application.Experiences.Queries.GetExperienceSelectionList
{
    public class GetExperienceSelectionListQuery : IRequest<IEnumerable<ExperienceSelectionDTO>>
    {
    }
}
