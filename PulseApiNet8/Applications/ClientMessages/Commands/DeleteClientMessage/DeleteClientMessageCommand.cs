using MediatR;

namespace Application.ClientMessages.Commands.DeleteClientMessage
{
	public class DeleteClientMessageCommand : IRequest
	{
		public int Id { get; set; }
	}
}
