using Domain.enums;
using MediatR;

namespace Application.ReportReviews.Commands.UpsertReportReview
{
    public class UpsertReportReviewCommand : IRequest
    {
        public int ReportId { get; set; }
        public int ExperienceId { get; set; }
        public ReportReviewStatus? Status { get; set; }
        public string? Comment { get; set; }
    }
}
