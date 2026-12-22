using Domain;
using MediatR;

namespace Application.Reports.Queries.GetReportByExperience
{
	public class GetReportByExperienceQuery : IRequest<Report?>
	{
		public int ExperienceId { get; set; }
        public bool IncludeArchive { get; set; }
	}
}
