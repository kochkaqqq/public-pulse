using Application.Interfaces;
using MediatR;

namespace Application.ClientMessages.Commands.AddClientMessage
{
	public class AddClientMessageCommandHandler : IRequestHandler<AddClientMessageCommand>
	{
		private readonly IDbContext _context;

		public AddClientMessageCommandHandler(IDbContext context)
		{
			_context = context;
		}

		public async Task Handle(AddClientMessageCommand request, CancellationToken cancellationToken)
		{
			var entity = new Domain.ClientMessage
			{
				FirstName =  request.FirstName,
				LastName = request.LastName,
				Surname = request.Surname,
				PhoneNumber = request.PhoneNumber,
				TgUsername = request.TgUsername,
				ConnectionMethod = request.ConnectionMethod,
				Address = request.Address,
				MessageText = request.MessageText,
				Priority = request.Priority,
				IsDeal = request.IsDeal,
				CreatedAt = DateTime.Now,
				Status = Domain.enums.ClientMessageStatus.Wait
			};

			await _context.ClientMessages.AddAsync(entity, cancellationToken);

			await _context.SaveChangesAsync(cancellationToken);
		}
	}
}
