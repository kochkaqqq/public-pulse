using Application.Exceptions;
using Application.Interfaces;
using Domain;
using Domain.enums;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.ReportReviews.Commands.UpsertReportReview
{
    public class UpsertReportReviewCommandHandler : IRequestHandler<UpsertReportReviewCommand>
    {
        private readonly IDbContext _dbContext;

        public UpsertReportReviewCommandHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task Handle(UpsertReportReviewCommand request, CancellationToken cancellationToken)
        {
            await using var transaction = await _dbContext.Database.BeginTransactionAsync(cancellationToken);

            try
            {
                var experience = await _dbContext.Experiences
                    .Include(e => e.Workers)
                    .FirstOrDefaultAsync(e => e.ExperienceId == request.ExperienceId, cancellationToken)
                    ?? throw new NotFoundException(nameof(Experience), request.ExperienceId.ToString());

                var report = request.ReportId > 0
                    ? await _dbContext.Reports.FirstOrDefaultAsync(r => r.ReportId == request.ReportId, cancellationToken)
                    : await _dbContext.Reports.FirstOrDefaultAsync(r => r.ExperienceId == request.ExperienceId, cancellationToken);

                if (report == null)
                {
                    throw new InvalidOperationException("Невозможно оценить выезд без отчёта");
                }

                var existing = await _dbContext.ReportReviews
                    .FirstOrDefaultAsync(r => r.ReportId == report.ReportId, cancellationToken);

                if (request.Status == null)
                {
                    if (existing != null)
                    {
                        _dbContext.ReportReviews.Remove(existing);
                    }
                    experience.ReportState = ReportState.NotChecked;
                }
                else
                {
                    if (existing != null)
                    {
                        existing.Status = request.Status.Value;
                        existing.Comment = request.Comment ?? string.Empty;
                    }
                    else
                    {
                        var entity = new ReportReview
                        {
                            ReportId = report.ReportId,
                            Report = report,
                            Status = request.Status.Value,
                            Comment = request.Comment ?? string.Empty,
                            CreatedAt = DateTime.UtcNow
                        };
                        await _dbContext.ReportReviews.AddAsync(entity, cancellationToken);
                    }

                    experience.ReportState = request.Status.Value == ReportReviewStatus.Approved
                        ? ReportState.Approved
                        : ReportState.Rejected;
                }

                await _dbContext.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
            }
            catch
            {
                await transaction.RollbackAsync(cancellationToken);
                throw;
            }
        }
    }
}
