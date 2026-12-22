using Domain.DTO.ClientMessages;
using Domain.Filters;
using MediatR;

namespace Application.ClientMessages.Queries.GetClientMessageList
{
	public class GetClientMessageListQuery : IRequest<List<ClientMessageListElementDTO>>
	{
		public ClientMessageFilter Filter { get; set; } = new ClientMessageFilter();
	}
}
