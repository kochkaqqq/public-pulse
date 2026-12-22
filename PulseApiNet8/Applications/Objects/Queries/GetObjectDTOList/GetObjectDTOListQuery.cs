using Domain.DTO;
using Domain.enums;
using Domain.Filters;
using MediatR;

namespace Application.Objects.Queries.GetObjectDTOList
{
	public class GetClientDTOListQuery : IRequest<Tuple<IEnumerable<ClientListElementDTO>, int>>
	{
		public int Page { get; set; } = 1;
		public int PageEntitiesCount { get; set; } = 25;
		public ClientSortField SortField { get; set; } = ClientSortField.CreatedDate;
		public bool SortAscending { get; set; } = false;
		public ClientFilter ClientFilter { get; set; } = new();
	}
}
