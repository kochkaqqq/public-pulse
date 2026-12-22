using Domain.DTO.Clients;
using MediatR;

namespace Application.Objects.Queries.GetParentClientSelectionList
{
    public class GetParentClientSelectionListQuery : IRequest<IEnumerable<ClientSelectionDTO>>
    {
    }
}
