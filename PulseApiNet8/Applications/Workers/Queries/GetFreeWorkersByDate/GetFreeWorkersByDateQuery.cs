using Domain;
using MediatR;

namespace Application.Workers.Queries.GetFreeWorkersByDate
{
	public class GetFreeWorkersByDateQuery : IRequest<List<Worker>>
	{
		public DateTime Date { get; set; }
	}
}
