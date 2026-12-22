using MediatR;

namespace Application.Workers.Queries.GetWorkerFinancialStats
{
    public class GetWorkerFinancialStatsQuery : IRequest<WorkerFinancialStatsDTO>
    {
        public int WorkerId { get; set; }
        public DateTime? FromDate { get; set; }
        public DateTime? ToDate { get; set; }
    }

    public class WorkerFinancialStatsDTO
    {
        public int ShiftSalary { get; set; }
        public int HourSalary { get; set; }
        public int TotalShifts { get; set; }
        public int TotalWorkedMinutes { get; set; }
        public double SalaryEarned { get; set; }
        public int GuaranteeVisitCount { get; set; }
        public int RegularVisitCount { get; set; }
        public List<FinancialMonthlyBreakdown> MonthlyBreakdown { get; set; } = new();
    }

    public class FinancialMonthlyBreakdown
    {
        public int Year { get; set; }
        public int Month { get; set; }
        public int Shifts { get; set; }
        public int WorkedMinutes { get; set; }
        public double Salary { get; set; }
    }
}
