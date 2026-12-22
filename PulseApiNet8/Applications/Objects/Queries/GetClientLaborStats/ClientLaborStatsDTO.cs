using System;
using System.Collections.Generic;

namespace Application.Objects.Queries.GetClientLaborStats
{
    public class ClientLaborStatsDTO
    {
        public double TotalManMinutes { get; set; }
        public double TotalManHours { get; set; }
        public int TotalExperiences { get; set; }
        public int UniqueWorkersCount { get; set; }
        public int MissingTimeExperiencesCount { get; set; }
        public double AverageExperienceDurationMinutes { get; set; }

        public List<WorkerLaborStatItemDTO> WorkerBreakdown { get; set; } = new();
        public List<DailyLaborStatItemDTO> DailyBreakdown { get; set; } = new();
        public List<ExperienceLaborItemDTO> ExperienceItems { get; set; } = new();
    }

    public class WorkerLaborStatItemDTO
    {
        public int WorkerId { get; set; }
        public string WorkerName { get; set; } = string.Empty;
        public double TotalMinutes { get; set; }
        public double TotalHours { get; set; }
        public int ExperienceCount { get; set; }
        public double Percentage { get; set; }
    }

    public class DailyLaborStatItemDTO
    {
        public string DateString { get; set; } = string.Empty;
        public int Day { get; set; }
        public int Month { get; set; }
        public int Year { get; set; }
        public double TotalManMinutes { get; set; }
        public double TotalManHours { get; set; }
        public int ExperienceCount { get; set; }
    }

    public class ExperienceLaborItemDTO
    {
        public int ExperienceId { get; set; }
        public DateTime Date { get; set; }
        public int? RequestId { get; set; }
        public string WorkPlan { get; set; } = string.Empty;
        public DateTime? StartTime { get; set; }
        public DateTime? EndTime { get; set; }
        public double DurationMinutes { get; set; }
        public bool HasValidTime { get; set; }
        public int WorkerCount { get; set; }
        public List<string> WorkerNames { get; set; } = new();
        public double TotalManMinutes { get; set; }
        public double TotalManHours { get; set; }
    }
}
