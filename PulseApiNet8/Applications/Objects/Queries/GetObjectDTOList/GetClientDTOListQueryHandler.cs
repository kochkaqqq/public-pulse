using Application.Interfaces;
using Domain;
using Domain.DTO;
using Domain.enums;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Objects.Queries.GetObjectDTOList
{
	public class GetClientDTOListQueryHandler : IRequestHandler<GetClientDTOListQuery, Tuple<IEnumerable<ClientListElementDTO>, int>>
	{
		private readonly IDbContext _dbContext;

		public GetClientDTOListQueryHandler(IDbContext dbContext)
		{
			_dbContext = dbContext;
		}

		private static IQueryable<Client> ApplySorting(IQueryable<Client> query, ClientSortField field, bool ascending)
		{
			IOrderedQueryable<Client> ordered = field switch
			{
				ClientSortField.ClientId => ascending
					? query.OrderBy(c => c.ClientId)
					: query.OrderByDescending(c => c.ClientId),
				ClientSortField.Name => ascending
					? query.OrderBy(c => c.Name)
					: query.OrderByDescending(c => c.Name),
				ClientSortField.Address => ascending
					? query.OrderBy(c => c.Address)
					: query.OrderByDescending(c => c.Address),
				ClientSortField.Contact => ascending
					? query.OrderBy(c => c.Contact)
					: query.OrderByDescending(c => c.Contact),
				ClientSortField.EMail => ascending
					? query.OrderBy(c => c.EMail)
					: query.OrderByDescending(c => c.EMail),
				ClientSortField.Phone => ascending
					? query.OrderBy(c => c.Phone)
					: query.OrderByDescending(c => c.Phone),
				_ => ascending
					? query.OrderBy(c => c.CreatedDate)
					: query.OrderByDescending(c => c.CreatedDate)
			};

			// Stable tie-breaker: equal sort values would otherwise produce a
			// non-deterministic order, making paged pages overlap across requests.
			return ascending
				? ordered.ThenBy(c => c.ClientId)
				: ordered.ThenByDescending(c => c.ClientId);
		}

		public async Task<Tuple<IEnumerable<ClientListElementDTO>, int>> Handle(GetClientDTOListQuery request, CancellationToken cancellationToken)
		{
			var query = _dbContext.Clients
				.Include(c => c.Requests)
				.AsNoTracking();

			var filter = request.ClientFilter;

			if (filter.Name != string.Empty)
				query = query.Where(c => c.Name.ToLower().Contains(filter.Name.ToLower()));

			if (filter.Address != string.Empty)
				query = query.Where(c => c.Address.ToLower().Contains(filter.Address.ToLower()));

			if (filter.Contact != string.Empty)
				query = query.Where(c => c.Contact.ToLower().Contains(filter.Contact.ToLower()));

			if (filter.EMail != string.Empty)
				query = query.Where(c => c.EMail.ToLower().Contains(filter.EMail.ToLower()));

			if (filter.Phone != string.Empty)
				query = query.Where(c => c.Phone.ToLower().Contains(filter.Phone.ToLower()));

			if (filter.FromDate != null)
				query = query.Where(c => c.CreatedDate >= filter.FromDate);

			if (filter.ToDate != null)
				query = query.Where(c => c.CreatedDate <= filter.ToDate);

			if (filter.RequestName != string.Empty)
				query = query.Where(c => c.Requests!.Any(r => r.ReasonRequest.ToLower().Contains(filter.RequestName.ToLower())));

			if (filter.ExperienceName != string.Empty)
				query = query.Where(c => c.Requests!.Any(r => r.Experiencies!.Any(e =>
					e.WorkPlan.ToLower().Contains(filter.ExperienceName.ToLower()) ||
					e.DoneWork.ToLower().Contains(filter.ExperienceName.ToLower()))));

			if (filter.WorkerIds.Count > 0)
				query = query.Where(c => c.Requests!.Any(r => r.Experiencies!.Any(e =>
					filter.WorkerIds.All(wid => e.Workers.Any(w => w.WorkerId == wid)))));

			if (filter.ParentId > 0)
				query = query.Where(c => c.ParentId == filter.ParentId);

			query = ApplySorting(query, request.SortField, request.SortAscending);

			var count = await query.CountAsync();
			var res = await query.Skip(request.PageEntitiesCount * (request.Page - 1))
				.Take(request.PageEntitiesCount)
				.Select(x => new ClientListElementDTO()
				{
					ClientId = x.ClientId,
					Name = x.Name,
					Contact = x.Contact,
					ParentId = x.ParentId,
					IsArchive = x.Requests != null &&
						x.Requests.Any() &&
						!x.Requests.Where(r => r.Status == Domain.enums.Status.Finished).Any()
				})
				.ToArrayAsync();

			return new Tuple<IEnumerable<ClientListElementDTO>, int>(res, count);
		}
	}
}
