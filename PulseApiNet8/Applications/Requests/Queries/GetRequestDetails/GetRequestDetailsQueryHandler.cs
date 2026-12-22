using MediatR;
using Application.Interfaces;
using Application.Exceptions;
using Domain;
using Microsoft.EntityFrameworkCore;

namespace Application.Requests.Queries.GetRequestDetails
{
    public class GetRequestDetailsQueryHandler : IRequestHandler<GetRequestDetailsQuery, Request>
    {
        private readonly IDbContext _dbContext;

        public GetRequestDetailsQueryHandler(IDbContext dbContext) => _dbContext = dbContext;

        public async Task<Request> Handle(GetRequestDetailsQuery request, CancellationToken cancellationToken)
        {
            var query = _dbContext.Requests.AsQueryable();
            if (request.IncludeArchive) query = query.IgnoreQueryFilters();
            var entity = await query
				.AsNoTrackingWithIdentityResolution()
                .Include(r => r.Manager)
                .Include(r => r.Client)
                .Include(r => r.Parent)
                .Include(r => r.Document)
				.Include(r => r.Files)
                .Include(r => r.Attachments)
                .FirstOrDefaultAsync(req => req.RequestId == request.RequestId, cancellationToken);

            if (entity == null)
            {
                throw new NotFoundException(nameof(Request), request.RequestId.ToString());
            }

            return entity;
        }
    }
}
