using Application.Interfaces;
using Domain.enums;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.CommonQueries.GetDashboardStats;

public sealed record GetWorkerDashboardStatsQuery(int WorkerId, DateOnly From, DateOnly To)
    : IRequest<WorkerDashboardStats>;

public sealed record WorkerDashboardStats(
    int TotalVisits,
    double WorkedMinutes,
    int FailedVisits,
    int CleanVisits,
    int VisitsWithRemarks,
    int UnassessedVisits,
    int VisitsWithReports,
    IReadOnlyDictionary<int, int> DifficultyCounts,
    WorkerDashboardBonus Bonus);

public sealed record WorkerDashboardBonus(
    IReadOnlyList<WorkerDashboardBonusRow> Rows,
    int TotalPoints,
    int RublesPerPoint,
    long AmountRubles);

public sealed record WorkerDashboardBonusRow(
    ExperienceDifficultyType DifficultyType,
    int VisitCount,
    int PointsPerVisit,
    int Points);

public sealed class GetWorkerDashboardStatsHandler(IDbContext db)
    : IRequestHandler<GetWorkerDashboardStatsQuery, WorkerDashboardStats>
{
    private const int RublesPerPoint = 300;
    private static readonly (ExperienceDifficultyType DifficultyType, int PointsPerVisit)[] BonusWeights =
    [
        (ExperienceDifficultyType.NoSurcharge, 0),
        (ExperienceDifficultyType.Simple, 1),
        (ExperienceDifficultyType.Medium, 2),
        (ExperienceDifficultyType.Complex, 3),
        (ExperienceDifficultyType.Commissioning, 5)
    ];

    public async Task<WorkerDashboardStats> Handle(GetWorkerDashboardStatsQuery query, CancellationToken cancellationToken)
    {
        var startDate = query.From.ToDateTime(TimeOnly.MinValue);
        var endDate = query.To.ToDateTime(TimeOnly.MinValue);
        var visits = await (
            from visit in db.Experiences.AsNoTracking()
            where !visit.IsArchive && visit.Date >= startDate && visit.Date <= endDate
                && visit.Workers.Any(worker => worker.WorkerId == query.WorkerId)
            join entry in db.WorkerReportInfos.Where(entry => entry.WorkerId == query.WorkerId)
                on visit.ExperienceId equals entry.ExperienceId into workerEntries
            from entry in workerEntries.DefaultIfEmpty()
            select new
            {
                visit.DifficultyType,
                HasReport = db.Reports.Any(report => report.ExperienceId == visit.ExperienceId && !report.IsArchive),
                HasRemarks = visit.WorkAssessment == null ? (bool?)null : visit.WorkAssessment.HasRemarks,
                HasPersonalRemarks = visit.WorkAssessment != null && visit.WorkAssessment.HasRemarks
                    && visit.WorkAssessment.Reasons.Any(reason => reason.WorkerIds.Contains(query.WorkerId)),
                TimeStart = entry == null ? (DateTime?)null : entry.TimeStart,
                TimeEnd = entry == null ? null : entry.TimeEnd
            }).ToListAsync(cancellationToken);

        var cleanVisitsByDifficulty = visits.Where(visit => visit.HasRemarks == false)
            .GroupBy(visit => visit.DifficultyType).ToDictionary(group => group.Key, group => group.Count());
        var bonusRows = BonusWeights.Select(weight =>
        {
            var count = cleanVisitsByDifficulty.GetValueOrDefault(weight.DifficultyType);
            return new WorkerDashboardBonusRow(weight.DifficultyType, count, weight.PointsPerVisit, count * weight.PointsPerVisit);
        }).ToArray();
        var totalPoints = bonusRows.Sum(row => row.Points);

        return new WorkerDashboardStats(
            visits.Count,
            visits.Sum(visit => visit.TimeStart is { } start && visit.TimeEnd is { } end && end > start
                ? (end - start).TotalMinutes : 0),
            visits.Count(visit => visit.HasPersonalRemarks),
            cleanVisitsByDifficulty.Values.Sum(),
            visits.Count(visit => visit.HasRemarks == true),
            visits.Count(visit => visit.HasRemarks == null),
            visits.Count(visit => visit.HasReport),
            visits.GroupBy(visit => (int)visit.DifficultyType).ToDictionary(group => group.Key, group => group.Count()),
            new WorkerDashboardBonus(bonusRows, totalPoints, RublesPerPoint, (long)totalPoints * RublesPerPoint));
    }
}
