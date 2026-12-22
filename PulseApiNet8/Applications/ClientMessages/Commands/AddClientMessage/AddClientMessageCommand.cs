using Domain.enums;
using MediatR;

namespace Application.ClientMessages.Commands.AddClientMessage
{
	public class AddClientMessageCommand : IRequest
	{
		public string FirstName { get; set; } = null!;
		public string? LastName { get; set; }
		public string? Surname { get; set; }
		public string PhoneNumber { get; set; } = null!;
		public string? TgUsername { get; set; }
		public ClientConnectionMethod ConnectionMethod { get; set; } = ClientConnectionMethod.Phone;
		public string Address { get; set; } = null!;
		public string MessageText { get; set; } = null!;
		public ClientMessagePriority Priority { get; set; }
		public bool IsDeal { get; set; }
	}
}
