using Application.Exceptions;
using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.ClientMessages.Commands.UpdateClientMessage
{
	public class UpdateClientMessageCommandHandler : IRequestHandler<UpdateClientMessageCommand>
	{
		private readonly IDbContext _context;

		public UpdateClientMessageCommandHandler(IDbContext context)
		{
			_context = context;
		}

		public async Task Handle(UpdateClientMessageCommand request, CancellationToken cancellationToken)
		{
			var entity = await _context.ClientMessages.FirstOrDefaultAsync(cm => cm.Id == request.Id, cancellationToken);

			if (entity == null)
			{
				throw new NotFoundException(nameof(ClientMessage), request.Id.ToString());
			}

			entity.Status = request.Status;

			await _context.SaveChangesAsync(cancellationToken);
		}
	}
}
