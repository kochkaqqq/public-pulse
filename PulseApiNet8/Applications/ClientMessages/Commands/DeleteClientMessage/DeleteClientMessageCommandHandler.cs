using Application.Exceptions;
using Application.Interfaces;
using Domain;
using MediatR;

namespace Application.ClientMessages.Commands.DeleteClientMessage
{
	public class DeleteClientMessageCommandHandler : IRequestHandler<DeleteClientMessageCommand>
	{
		private readonly IDbContext _context;
		public DeleteClientMessageCommandHandler(IDbContext context)
		{
			_context = context;
		}
		public async Task Handle(DeleteClientMessageCommand request, CancellationToken cancellationToken)
		{
			var entity = await _context.ClientMessages.FindAsync(new object[] { request.Id }, cancellationToken);

			if (entity == null)
			{
				throw new NotFoundException(nameof(ClientMessage), request.Id.ToString());
			}

			_context.ClientMessages.Remove(entity);
			await _context.SaveChangesAsync(cancellationToken);
		}
	}
}
