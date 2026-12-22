using Domain.enums;
using MediatR;

namespace Application.ClientMessages.Commands.UpdateClientMessage
{
	public class UpdateClientMessageCommand : IRequest
	{
		public int Id { get; set; }
		public ClientMessageStatus Status { get; set; }
	}
}
