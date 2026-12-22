using MediatR;
using Application.Interfaces;
using Application.Exceptions;
using Domain;
using Microsoft.EntityFrameworkCore;

namespace Application.Experiences.Commands.DeleteExperience
{
    public class DeleteExperienceCommandHandler : IRequestHandler<DeleteExperienceCommand, DeleteExperienceResult>
    {
        private readonly IDbContext _dbContext;

        private readonly Application.Chats.ChatLifecycle? _chats;
        public DeleteExperienceCommandHandler(IDbContext dbContext, Application.Chats.ChatLifecycle? chats = null)
        { _dbContext = dbContext; _chats = chats; }

        public async Task<DeleteExperienceResult> Handle(DeleteExperienceCommand request, CancellationToken cancellationToken)
        {
            await using var chatTransaction = await Application.Chats.ChatMutation.BeginAsync(_dbContext, cancellationToken);
            var chatBefore = _chats == null ? null : await _chats.ExperienceRecipientsAsync(request.Id, cancellationToken);
            var exp = await _dbContext.Experiences
                .IgnoreQueryFilters()
                .Include(e => e.WorkerReportInfos)
                .Include(e => e.Report)
                    .ThenInclude(r => r!.MediaFiles)
                .Include(e => e.Report)
                    .ThenInclude(r => r!.ReportReview)
                .FirstOrDefaultAsync(e => e.ExperienceId == request.Id, cancellationToken) ??
                throw new NotFoundException(nameof(Experience), request.Id.ToString());

            var s3Keys = new List<string>();

            if (exp.WorkerReportInfos.Any())
                _dbContext.WorkerReportInfos.RemoveRange(exp.WorkerReportInfos);

            if (exp.Report != null)
            {
                s3Keys = exp.Report.MediaFiles.Select(mf => mf.FileLink).ToList();

                if (exp.Report.MediaFiles.Any())
                    _dbContext.MediaFiles.RemoveRange(exp.Report.MediaFiles);

                if (exp.Report.ReportReview != null)
                    _dbContext.ReportReviews.Remove(exp.Report.ReportReview);

                _dbContext.Reports.Remove(exp.Report);
            }

            if (_chats != null) await _chats.FreezeExperienceAsync(exp, cancellationToken);
            _dbContext.Experiences.Remove(exp);
            await _dbContext.SaveChangesAsync(cancellationToken);
            await chatTransaction.CommitAsync(cancellationToken);
            if (_chats != null) await _chats.ExperienceChangedAsync(chatBefore);

            return new DeleteExperienceResult { S3Keys = s3Keys };
        }
    }
}
