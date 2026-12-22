using Application.Interfaces;
using MediatR;
using Microsoft.EntityFrameworkCore;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

namespace Application.Objects.Queries.GetClientLaborStats
{
    public class GetClientLaborStatsQueryHandler : IRequestHandler<GetClientLaborStatsQuery, ClientLaborStatsDTO>
    {
        private readonly IDbContext _dbContext;

        public GetClientLaborStatsQueryHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<ClientLaborStatsDTO> Handle(GetClientLaborStatsQuery request, CancellationToken cancellationToken)
        {
            var query = _dbContext.Experiences
                .AsNoTracking()
                .Include(e => e.Workers)
                .Include(e => e.Report)
                .Include(e => e.Request)
                .Where(e => e.Request.Client.ClientId == request.ClientId);

            if (request.FromDate.HasValue)
            {
                var from = request.FromDate.Value.Date;
                query = query.Where(e => e.Date >= from);
            }

            if (request.ToDate.HasValue)
            {
                // Include entire end day (up to 23:59:59.999)
                var to = request.ToDate.Value.Date.AddDays(1).AddTicks(-1);
                query = query.Where(e => e.Date <= to);
            }

            if (request.WorkerId.HasValue)
            {
                query = query.Where(e => e.Workers.Any(w => w.WorkerId == request.WorkerId.Value));
            }

            var experiences = await query
                .OrderByDescending(e => e.Date)
                .ThenByDescending(e => e.ExperienceId)
                .ToListAsync(cancellationToken);

            if (!experiences.Any())
            {
                return new ClientLaborStatsDTO();
            }

            var experienceItems = new List<ExperienceLaborItemDTO>();
            var workerMinutesMap = new Dictionary<int, (string Name, double Minutes, int Count)>();
            var dailyMap = new Dictionary<DateTime, (double Minutes, int Count)>();
            int missingTimeCount = 0;
            var allExperienceDurations = new List<double>();

            foreach (var exp in experiences)
            {
                var startTime = exp.Report?.StartTime;
                var endTime = exp.Report?.EndTime;

                bool hasValidTime = startTime.HasValue && endTime.HasValue && endTime.Value > startTime.Value;
                double visitDurationMinutes = 0;

                if (hasValidTime)
                {
                    visitDurationMinutes = (endTime!.Value - startTime!.Value).TotalMinutes;
                    allExperienceDurations.Add(visitDurationMinutes);
                }
                else
                {
                    missingTimeCount++;
                }

                var assignedWorkers = exp.Workers?.ToList() ?? new List<Domain.Worker>();
                var workerNames = assignedWorkers.Select(w => w.Name).ToList();

                // If filtering by specific worker, man-minutes is just the visitDuration (1 worker's time)
                // If all workers, man-minutes is visitDuration * assignedWorkers.Count
                double totalManMinutesForVisit = request.WorkerId.HasValue
                    ? visitDurationMinutes
                    : visitDurationMinutes * Math.Max(1, assignedWorkers.Count);

                experienceItems.Add(new ExperienceLaborItemDTO
                {
                    ExperienceId = exp.ExperienceId,
                    Date = exp.Date,
                    RequestId = exp.Request?.RequestId,
                    WorkPlan = exp.WorkPlan ?? string.Empty,
                    StartTime = startTime,
                    EndTime = endTime,
                    DurationMinutes = Math.Round(visitDurationMinutes, 1),
                    HasValidTime = hasValidTime,
                    WorkerCount = assignedWorkers.Count,
                    WorkerNames = workerNames,
                    TotalManMinutes = Math.Round(totalManMinutesForVisit, 1),
                    TotalManHours = Math.Round(totalManMinutesForVisit / 60.0, 2),
                });

                // Tally daily
                var dateKey = exp.Date.Date;
                if (!dailyMap.ContainsKey(dateKey))
                {
                    dailyMap[dateKey] = (0, 0);
                }
                var currentDay = dailyMap[dateKey];
                dailyMap[dateKey] = (currentDay.Minutes + totalManMinutesForVisit, currentDay.Count + 1);

                // Tally worker breakdown
                if (request.WorkerId.HasValue)
                {
                    var targetWorker = assignedWorkers.FirstOrDefault(w => w.WorkerId == request.WorkerId.Value);
                    if (targetWorker != null)
                    {
                        if (!workerMinutesMap.ContainsKey(targetWorker.WorkerId))
                        {
                            workerMinutesMap[targetWorker.WorkerId] = (targetWorker.Name, 0, 0);
                        }
                        var cur = workerMinutesMap[targetWorker.WorkerId];
                        workerMinutesMap[targetWorker.WorkerId] = (targetWorker.Name, cur.Minutes + visitDurationMinutes, cur.Count + 1);
                    }
                }
                else
                {
                    foreach (var w in assignedWorkers)
                    {
                        if (!workerMinutesMap.ContainsKey(w.WorkerId))
                        {
                            workerMinutesMap[w.WorkerId] = (w.Name, 0, 0);
                        }
                        var cur = workerMinutesMap[w.WorkerId];
                        workerMinutesMap[w.WorkerId] = (w.Name, cur.Minutes + visitDurationMinutes, cur.Count + 1);
                    }
                }
            }

            double totalMinutes = experienceItems.Sum(i => i.TotalManMinutes);
            double totalHours = Math.Round(totalMinutes / 60.0, 2);
            double avgDuration = allExperienceDurations.Any() ? allExperienceDurations.Average() : 0;

            var workerBreakdown = workerMinutesMap.Select(kvp => new WorkerLaborStatItemDTO
            {
                WorkerId = kvp.Key,
                WorkerName = kvp.Value.Name,
                TotalMinutes = Math.Round(kvp.Value.Minutes, 1),
                TotalHours = Math.Round(kvp.Value.Minutes / 60.0, 2),
                ExperienceCount = kvp.Value.Count,
                Percentage = totalMinutes > 0 ? Math.Round((kvp.Value.Minutes / totalMinutes) * 100, 1) : 0,
            })
            .OrderByDescending(w => w.TotalMinutes)
            .ToList();

            var dailyBreakdown = dailyMap.Select(kvp => new DailyLaborStatItemDTO
            {
                DateString = kvp.Key.ToString("yyyy-MM-dd"),
                Day = kvp.Key.Day,
                Month = kvp.Key.Month,
                Year = kvp.Key.Year,
                TotalManMinutes = Math.Round(kvp.Value.Minutes, 1),
                TotalManHours = Math.Round(kvp.Value.Minutes / 60.0, 2),
                ExperienceCount = kvp.Value.Count,
            })
            .OrderBy(d => d.DateString)
            .ToList();

            return new ClientLaborStatsDTO
            {
                TotalManMinutes = Math.Round(totalMinutes, 1),
                TotalManHours = totalHours,
                TotalExperiences = experiences.Count,
                UniqueWorkersCount = workerMinutesMap.Count,
                MissingTimeExperiencesCount = missingTimeCount,
                AverageExperienceDurationMinutes = Math.Round(avgDuration, 1),
                WorkerBreakdown = workerBreakdown,
                DailyBreakdown = dailyBreakdown,
                ExperienceItems = experienceItems,
            };
        }
    }
}
