using Domain;
using MediatR;

namespace Application.ClientMessages.Queries.GetClientMessage
{
	public class GetClientMessageQuery : IRequest<ClientMessage>
	{
		public int Id { get; set; }
	}
}
