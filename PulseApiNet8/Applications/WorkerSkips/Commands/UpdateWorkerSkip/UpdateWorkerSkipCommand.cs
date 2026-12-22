using Domain.enums;
using MediatR;

namespace Application.WorkerSkips.Commands.UpdateWorkerSkip
{
	public class UpdateWorkerSkipCommand : IRequest
	{
		public int WorkerId { get; set; }
		public DateTime DateTime { get; set; }
		public WorkerSkipReason Reason { get; set; }
	}
}
