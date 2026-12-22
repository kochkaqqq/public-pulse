using MediatR;

namespace Application.Reports.Commands.UpdateManagerComment
{
	public class UpdateManagerCommentCommand : IRequest
	{
		public int ReportId { get; set; }
		public string ManagerComment { get; set; } = null!;
	}
}
