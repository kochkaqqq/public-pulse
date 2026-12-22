using Domain.enums;

namespace Domain
{
    public class ReportReview
    {
        public int ReportReviewId { get; set; }
        public int ReportId { get; set; }
        public Report Report { get; set; } = null!;
        public ReportReviewStatus Status { get; set; }
        public string Comment { get; set; } = string.Empty;
        public DateTime CreatedAt { get; set; }
    }
}
