using Application.Exceptions;
using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.ClientMessages.Queries.GetClientMessage
{
	public class GetClientMessageQueryHandler : IRequestHandler<GetClientMessageQuery, ClientMessage>
	{
		private readonly IDbContext _context;

		public GetClientMessageQueryHandler(IDbContext context)
		{
			_context = context;
		}

		public async Task<ClientMessage> Handle(GetClientMessageQuery request, CancellationToken cancellationToken)
		{
			var entity = await _context.ClientMessages.FirstOrDefaultAsync(cm => cm.Id == request.Id, cancellationToken);

			if (entity == null)
			{
				throw new NotFoundException(nameof(ClientMessage), request.Id.ToString());
			}

			return entity;
		}
	}
}
