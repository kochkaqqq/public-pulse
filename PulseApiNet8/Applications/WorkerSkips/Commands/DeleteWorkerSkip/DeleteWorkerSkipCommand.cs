using MediatR;

namespace Application.WorkerSkips.Commands.DeleteWorkerSkip
{
	public class DeleteWorkerSkipCommand : IRequest
	{
		public int WorkerId { get; set; }
		public DateTime DateTime { get; set; }
	}
}
