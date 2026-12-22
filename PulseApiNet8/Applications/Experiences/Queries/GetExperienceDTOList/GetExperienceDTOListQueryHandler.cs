using Application.Interfaces;
using Domain;
using Domain.DTO;
using Domain.enums;
using MediatR;
using Microsoft.EntityFrameworkCore;
using System.Data.SqlClient;

namespace Application.Experiences.Queries.GetExperienceDTOList
{
	public class GetExperienceDTOListQueryHandler : IRequestHandler<GetExperinceDTOListQuery, Tuple<IEnumerable<ExperienceListElementDTO>, int>>
	{
		private readonly IDbContext _dbContext;

		public GetExperienceDTOListQueryHandler(IDbContext dbContext)
		{
			_dbContext = dbContext;
		}

		public async Task<Tuple<IEnumerable<ExperienceListElementDTO>, int>> Handle(GetExperinceDTOListQuery request, CancellationToken cancellationToken)
		{
			var filter = request.ExperienceFilter;
			var garant = filter.IsSubcontractWork.HasValue ? true : filter.Garant;

			var arr = _dbContext.Experiences
				.AsNoTracking()
				.Include(e => e.Request)
				.Include(e => e.Request.Client)
				.Include(e => e.Workers)
				.Include(e => e.Report)
				.Where(e => (filter.Client == null || e.Request.Client.ClientId == filter.Client.ClientId) &&
					(filter.Request == null || filter.Request.RequestId == 0 || e.Request.RequestId == filter.Request.RequestId) &&
					(filter.FromDate == null || e.Date >= filter.FromDate.Value.Date) &&
					(filter.ToDate == null || e.Date <= filter.ToDate.Value.Date) &&
					(garant == null || e.Garant == garant) &&
					(filter.IsSubcontractWork == null || e.IsSubcontractWork == filter.IsSubcontractWork) &&
					(filter.WorkPlan == string.Empty || e.WorkPlan.ToLower().Contains(filter.WorkPlan.ToLower())) &&
					(filter.DoneWork == string.Empty || e.DoneWork.ToLower().Contains(filter.DoneWork.ToLower())) &&
					(filter.UsedMaterials == string.Empty || e.UsedMaterials.ToLower().Contains(filter.UsedMaterials.ToLower())) &&
					(filter.IsWorkDone == null || e.IsWorkDone == filter.IsWorkDone) &&
					(filter.RemainWork == string.Empty || e.RemainWork.ToLower().Contains(filter.RemainWork.ToLower())) &&
					(filter.IsWorkPlaceClean == null || e.IsWorkPlaceClean == filter.IsWorkPlaceClean) &&
					(filter.IsTaskAccepted == null || e.IsTaskAccepted == filter.IsTaskAccepted) &&
					(filter.ReportState == null || e.ReportState == filter.ReportState) &&
					(filter.AdditionalWorkFilter == null || filter.AdditionalWorkFilter == 0 ||
						(filter.AdditionalWorkFilter == 1 && e.AdditionalWork == null) ||
						(filter.AdditionalWorkFilter == 2 && e.AdditionalWork != null && !e.AdditionalWork.IsSignedByHead) ||
						(filter.AdditionalWorkFilter == 3 && e.AdditionalWork != null && e.AdditionalWork.IsSignedByHead)) &&
					(string.IsNullOrEmpty(filter.SearchText) ||
						(filter.SearchMode == SearchMode.All && (
							e.WorkPlan.ToLower().Contains(filter.SearchText.ToLower()) ||
							e.Request.ReasonRequest.ToLower().Contains(filter.SearchText.ToLower()) ||
							e.Request.Client.Name.ToLower().Contains(filter.SearchText.ToLower())
						)) ||
						(filter.SearchMode == SearchMode.Client &&
							e.Request.Client.Name.ToLower().Contains(filter.SearchText.ToLower())) ||
						(filter.SearchMode == SearchMode.Request &&
							e.Request.ReasonRequest.ToLower().Contains(filter.SearchText.ToLower())) ||
						(filter.SearchMode == SearchMode.Experience &&
							e.WorkPlan.ToLower().Contains(filter.SearchText.ToLower()))
					)
					);

			if (filter != null && filter.Workers != null && filter.Workers.Count > 0)
			{
				foreach (var worker in filter.Workers)
				{
					arr = arr.Where(e => e.Workers.FirstOrDefault(w => w.WorkerId == worker.Id) != null);
				}
			}

			var difficultyTypes = filter?.DifficultyTypes ?? [];
			if (filter?.IncludeUnspecifiedDifficulty == true)
			{
				var knownDifficultyTypes = Enum.GetValues<ExperienceDifficultyType>();
				arr = arr.Where(e => difficultyTypes.Contains(e.DifficultyType) || !knownDifficultyTypes.Contains(e.DifficultyType));
			}
			else if (difficultyTypes.Length > 0)
			{
				arr = arr.Where(e => difficultyTypes.Contains(e.DifficultyType));
			}

			if (filter?.HasReport is bool hasReport)
			{
				arr = arr.Where(e => _dbContext.Reports.Any(report =>
					report.ExperienceId == e.ExperienceId && !report.IsArchive) == hasReport);
			}

			arr = filter?.WorkAssessment switch
			{
				WorkAssessmentFilter.Unassessed => arr.Where(e => e.WorkAssessment == null),
				WorkAssessmentFilter.NoRemarks => arr.Where(e => e.WorkAssessment != null && !e.WorkAssessment.HasRemarks),
				WorkAssessmentFilter.HasRemarks => arr.Where(e => e.WorkAssessment != null && e.WorkAssessment.HasRemarks),
				_ => arr
			};
			if (filter?.WorkAssessmentReasons is { Length: > 0 } reasons)
				arr = arr.Where(e => e.WorkAssessment!.Reasons.Any(reason => reasons.Contains(reason.Type)));

			var count = await arr.CountAsync(cancellationToken);
			IQueryable<Experience> query = ApplySorting(arr, request.SortField, request.SortAscending);

			// Применяем пагинацию только если PageEntityCount > 0
			if (request.PageEntityCount > 0 && request.Page > 0)
			{
				query = query.Skip(request.PageEntityCount * (request.Page - 1))
							 .Take(request.PageEntityCount);
			}

			var res = await query.Select(x => new ExperienceListElementDTO()
			{
				ExperienceId = x.ExperienceId,
				Date = x.Date,
				ClientName = x.Request.Client.Name,
				ReasonRequest = x.Request.ReasonRequest,
				StartTime = x.TimeStart,
				WorkerList = string.Join(", ", x.Workers.Select(w => w.Name)),
				WorkPlan = x.WorkPlan,
				DoneWork = FindDoneWork(x.DoneWork, x.Report),
				ReportState = x.ReportState,
				UsedMaterials = (x.Report == null ? x.UsedMaterials : x.Report.UsedMaterials),
				IsAnyMediaFiles = (x.Report == null ? false : x.Report.MediaFiles.Any()),
				MediaFilesLinks = ((x.Report == null ? false : x.Report.MediaFiles.Any()) ? x.Report.MediaFiles.Select(mf => mf.FileLink) : null)
			}).ToArrayAsync(cancellationToken);

			return new Tuple<IEnumerable<ExperienceListElementDTO>, int>(res, count);
		}

		private static IQueryable<Experience> ApplySorting(IQueryable<Experience> query, ExperienceSortField field, bool ascending)
		{
			IOrderedQueryable<Experience> ordered = field switch
			{
				ExperienceSortField.StartTime => ascending
					? query.OrderBy(e => e.TimeStart)
					: query.OrderByDescending(e => e.TimeStart),
				ExperienceSortField.ReportState => ascending
					? query.OrderBy(e => e.ReportState)
					: query.OrderByDescending(e => e.ReportState),
				_ => ascending
					? query.OrderBy(e => e.Date)
					: query.OrderByDescending(e => e.Date)
			};

			// Stable tie-breaker: equal sort values would otherwise produce a
			// non-deterministic order, making paged pages overlap across requests.
			return ascending
				? ordered.ThenBy(e => e.ExperienceId)
				: ordered.ThenByDescending(e => e.ExperienceId);
		}

		private static string FindDoneWork(string experienceDoneWork, Report? report)
		{
			if (!string.IsNullOrEmpty(experienceDoneWork))
			{
				return experienceDoneWork;
			}
			else if (report != null)
			{
				return report.DoneWork;
			}
			else
			{
				return string.Empty;
			}
		}
	}
}
