using Domain.enums;
using MediatR;

namespace Application.WorkerSkips.Commands.CreateWorkerSkip
{
	public class CreateWorkerSkipCommand : IRequest
	{
		public int WorkerId { get; set; }
		public DateTime Date { get; set; }
		public WorkerSkipReason WorkerSkipReason { get; set; }
	}
}
