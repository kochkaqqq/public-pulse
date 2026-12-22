using Application.Interfaces;
using Domain;
using Domain.DTO.ClientMessages;
using LinqKit;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.ClientMessages.Queries.GetClientMessageList
{
	public class GetClientMessageListQueryHandler : IRequestHandler<GetClientMessageListQuery, List<ClientMessageListElementDTO>>
	{
		private readonly IDbContext _dbContext;

		public GetClientMessageListQueryHandler(IDbContext dbContext)
		{
			_dbContext = dbContext;
		}

		public async Task<List<ClientMessageListElementDTO>> Handle(GetClientMessageListQuery request, CancellationToken cancellationToken)
		{
			var predicate = PredicateBuilder.New<ClientMessage>(true);

			if (request.Filter != null && !string.IsNullOrEmpty(request.Filter.ClientPhone))
				predicate = predicate.And(cm => cm.PhoneNumber== request.Filter.ClientPhone);

			if (request.Filter != null && request.Filter.Priority != null)
				predicate = predicate.And(cm => cm.Priority >= request.Filter.Priority);

			if (request.Filter != null && request.Filter.Status != null)
				predicate = predicate.And(cm => cm.Status == request.Filter.Status);

			var res = await _dbContext.ClientMessages
				.AsNoTracking()
				.Where(predicate)
				.OrderByDescending(cm => cm.CreatedAt)
				.Select(cm => new ClientMessageListElementDTO()
				{
					Id = cm.Id,
					FirstName = cm.FirstName,
					LastName = cm.LastName,
					Surname = cm.Surname,
					Address = cm.Address,
					MessageText = cm.MessageText,
					DateCreated = cm.CreatedAt.ToString("yyyy-MM-dd HH:mm"),
					Status = cm.Status
				})
				.ToListAsync(cancellationToken);

			return res;
		}
	}
}
