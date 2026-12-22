using Application.Interfaces;
using Domain.DTO.Experiences;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Experiences.Queries.GetExperiencePlanTableDTOList
{
	public class GetExperiencePlanTableDTOListQueryHandler : IRequestHandler<GetExperiencePlanTableDTOListQuery, List<ExperiencePlanTableDTO>>
	{
		private readonly IDbContext dbContext;

		public GetExperiencePlanTableDTOListQueryHandler(IDbContext dbContext)
		{
			this.dbContext = dbContext;
		}

		public async Task<List<ExperiencePlanTableDTO>> Handle(GetExperiencePlanTableDTOListQuery request, CancellationToken cancellationToken)
		{
			var experiences = await dbContext.Experiences
				.AsNoTracking()
				.Include(e => e.Request)
				.Include(e => e.Request.Client)
				.Include(e => e.Workers)
				.Where(e => e.Date == request.Date)
				.Select(e => new
				{
					WorkerIds = e.Workers.Select(w => w.WorkerId).ToArray(),
					Plan = new ExperiencePlanTableDTO
					{
						ExperienceId = e.ExperienceId,
						Date = e.Date,
						ClientName = e.Request.Client.Name,
						StartTime = e.TimeStart,
						WorkerList = string.Join(", ", e.Workers.Select(w => w.Name)),
						ReasonRequest = e.Request.ReasonRequest,
						WorkPlan = e.WorkPlan,
						ReportState = e.ReportState,
					},
				}).ToListAsync(cancellationToken);

			var groups = experiences.GroupBy(e => string.Join(",", e.WorkerIds.Order()), e => e.Plan).ToArray();
			Random.Shared.Shuffle(groups);

			return groups.SelectMany(group => group
				.OrderBy(e => e.StartTime == null)
				.ThenBy(e => e.StartTime)
				.ThenBy(e => e.ExperienceId))
				.ToList();
		}
	}
}
