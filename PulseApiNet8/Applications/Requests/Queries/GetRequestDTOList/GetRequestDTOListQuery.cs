using Domain.DTO;
using Domain.enums;
using Domain.Filters;
using MediatR;

namespace Application.Requests.Queries.GetRequestDTOList
{
	public class GetRequestDTOListQuery : IRequest<Tuple<IEnumerable<RequestListElementDTO>, int>>
	{
		public int Page {  get; set; }
		public int PageEntitiesCount { get; set; }
		public RequestSortField SortField { get; set; } = RequestSortField.Date;
		public bool SortAscending { get; set; } = false;
		public RequestFilter RequestFilter { get; set; } = new();
	}
}
