using Application.Interfaces;
using Domain.DTO;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Domain.enums;
using Domain;

namespace Application.Requests.Queries.GetRequestDTOList
{
	public class GetRequestDTOListQueryHandler : IRequestHandler<GetRequestDTOListQuery, Tuple<IEnumerable<RequestListElementDTO>, int>>
	{
		private readonly IDbContext _dbContext;

		public GetRequestDTOListQueryHandler(IDbContext dbContext)
		{
			_dbContext = dbContext;
		}

		public async Task<Tuple<IEnumerable<RequestListElementDTO>, int>> Handle(GetRequestDTOListQuery request, CancellationToken cancellationToken)
		{
			var filter = request.RequestFilter;

			var arr = _dbContext.Requests
				.Include(r => r.Client)
				.Include(r => r.Manager)
				.Include(r => r.Document)
				.Include(r => r.Experiencies)
				.Where(r => (filter.ClientId == null || r.Client.ClientId == filter.ClientId) &&
					(filter.ReasonRequest == string.Empty || r.ReasonRequest.ToLower().Contains(filter.ReasonRequest.ToLower())) &&
					(filter.NecessaryFunds == string.Empty || r.NecessaryFunds.ToLower().Contains(filter.NecessaryFunds.ToLower())) &&
					(filter.ManagerId == null || r.Manager.ManagerId == filter.ManagerId) &&
					(filter.InternalInfo == string.Empty || r.InternalInfo.ToLower().Contains(filter.InternalInfo.ToLower())) &&
					(filter.Status == Status.None || r.Status == filter.Status) &&
					(filter.RequestType == null || r.RequestType == filter.RequestType) &&
					(filter.WorkResultType == DoneWorkActType.None || r.WorkResultType == filter.WorkResultType) &&
					(filter.FromDate == null || r.Date >= filter.FromDate) &&
					(filter.ToDate == null || r.Date <= filter.ToDate) &&
					(filter.WorkerId == null || r.Experiencies.Any(e => e.Workers.Any(w => w.WorkerId == filter.WorkerId))) &&
					(filter.IsDocAttached == null || (filter.IsDocAttached.Value ? r.Document != null : r.Document == null)) &&
					(filter.IsFileAttached == null || (r.RequestType != RequestType.Production && r.IsFileAttached == filter.IsFileAttached.Value)) &&
					(filter.AdditionalWorkFilter == null || filter.AdditionalWorkFilter == 0 ||
						(filter.AdditionalWorkFilter == 1 && !r.Experiencies.Any(e => e.AdditionalWork != null)) ||
						(filter.AdditionalWorkFilter == 2 && r.Experiencies.Any(e => e.AdditionalWork != null && !e.AdditionalWork.IsSignedByHead)) ||
						(filter.AdditionalWorkFilter == 3 && r.Experiencies.Any(e => e.AdditionalWork != null && e.AdditionalWork.IsSignedByHead))) &&
					(string.IsNullOrEmpty(filter.SearchText) ||
						(filter.SearchMode == SearchMode.All && (
							r.ReasonRequest.ToLower().Contains(filter.SearchText.ToLower()) ||
							r.Client.Name.ToLower().Contains(filter.SearchText.ToLower()) ||
							r.Experiencies.Any(e => e.WorkPlan.ToLower().Contains(filter.SearchText.ToLower()))
						)) ||
						(filter.SearchMode == SearchMode.Client &&
							r.Client.Name.ToLower().Contains(filter.SearchText.ToLower())) ||
						(filter.SearchMode == SearchMode.Request &&
							r.ReasonRequest.ToLower().Contains(filter.SearchText.ToLower())) ||
						(filter.SearchMode == SearchMode.Experience &&
							r.Experiencies.Any(e => e.WorkPlan.ToLower().Contains(filter.SearchText.ToLower())))
					)
				);

			arr = ApplySorting(arr, request.SortField, request.SortAscending);

			var count = await arr.CountAsync(cancellationToken);
			var data = await arr.Skip(request.PageEntitiesCount * (request.Page - 1))
				.Take(request.PageEntitiesCount)
				.Select(r => new RequestListElementDTO()
				{
					RequestId = r.RequestId,
					Date = r.Date,
					ClientName = r.Client.Name,
					ReasonRequest = r.ReasonRequest,
					Status = r.Status,
					IsFileAttached = r.IsFileAttached,
					RequestType = r.RequestType,
					ParentId = r.ParentId,
				}).ToArrayAsync(cancellationToken);

			return new Tuple<IEnumerable<RequestListElementDTO>, int>(data, count);
		}

		private static IQueryable<Request> ApplySorting(IQueryable<Request> query, RequestSortField field, bool ascending)
		{
			IOrderedQueryable<Request> ordered = field switch
			{
				RequestSortField.ReasonRequest => ascending
					? query.OrderBy(r => r.ReasonRequest)
					: query.OrderByDescending(r => r.ReasonRequest),
				RequestSortField.Status => ascending
					? query.OrderBy(r => r.Status)
					: query.OrderByDescending(r => r.Status),
				_ => ascending
					? query.OrderBy(r => r.Date)
					: query.OrderByDescending(r => r.Date)
			};

			// Stable tie-breaker: equal sort values would otherwise produce a
			// non-deterministic order, making paged pages overlap across requests.
			return ascending
				? ordered.ThenBy(r => r.RequestId)
				: ordered.ThenByDescending(r => r.RequestId);
		}
	}
}
