using System.Collections.Generic;
using Domain.DTO.Requests;
using MediatR;

namespace Application.Requests.Queries.GetClosingRequests
{
    public class GetClosingRequestsQuery : IRequest<List<ClosingRequestDTO>>
    {
        public int AdminId { get; set; }
        public bool IsSuperAdmin { get; set; }
        public int? FilterManagerId { get; set; }
    }
}
