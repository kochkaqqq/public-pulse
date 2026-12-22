using Domain;
using MediatR;

namespace Application.WorkerSkips.Queries.GetListByDay
{
	public class GetListByDayQuery : IRequest<List<WorkerSkip>>
	{
		public DateTime DateTime { get; set; }
	}
}
