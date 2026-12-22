using Application.Interfaces;
using Domain.DTO.Clients;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Objects.Queries.GetParentClientSelectionList
{
    public class GetParentClientSelectionListQueryHandler : IRequestHandler<GetParentClientSelectionListQuery, IEnumerable<ClientSelectionDTO>>
    {
        private readonly IDbContext _dbContext;

        public GetParentClientSelectionListQueryHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<IEnumerable<ClientSelectionDTO>> Handle(GetParentClientSelectionListQuery request, CancellationToken cancellationToken)
        {
            return await _dbContext.Clients
                .Include(c => c.Children)
                .Where(c => c.Children.Any())
                .AsNoTracking()
                .Select(c => new ClientSelectionDTO()
                {
                    ClientId = c.ClientId,
                    Name = c.Name,
                }).ToArrayAsync(cancellationToken);
        }
    }
}
