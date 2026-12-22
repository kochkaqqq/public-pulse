using MediatR;
using System;

namespace Application.Objects.Queries.GetClientLaborStats
{
    public class GetClientLaborStatsQuery : IRequest<ClientLaborStatsDTO>
    {
        public int ClientId { get; set; }
        public DateTime? FromDate { get; set; }
        public DateTime? ToDate { get; set; }
        public int? WorkerId { get; set; }
    }
}
