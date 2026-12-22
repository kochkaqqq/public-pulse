using Application.Exceptions;
using Application.Interfaces;
using Application.WorkerDowntimes;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.WorkerReportInfo.Commands.FillWorkerReportInfo;

public class FillWorkerReportInfoCommandHandler(IDbContext db, IWorkerShiftAccess access) : IRequestHandler<FillWorkerReportInfoCommand>
{
    public async Task Handle(FillWorkerReportInfoCommand request, CancellationToken cancellationToken)
    {
        var experienceId = request.ExperienceId;
        // ReportId is a legacy fallback; an unsaved report may have ID 0.
        if (experienceId == 0 && request.ReportId is <= 0)
            throw new ArgumentException("Идентификатор отчёта должен быть положительным.");
        if (experienceId == 0 && request.ReportId.HasValue)
            experienceId = await db.Reports.Where(r => r.ReportId == request.ReportId.Value)
                .Select(r => r.ExperienceId).SingleOrDefaultAsync(cancellationToken);
        if (experienceId == 0 && request.ReportId.HasValue)
            throw new NotFoundException("Report", request.ReportId.Value.ToString());
        WorkerShiftRules.ValidateIds(experienceId, request.WorkerId);
        await using var transaction = await WorkerShiftRules.LockExperienceAsync(db, experienceId, cancellationToken);
        await access.EnsureAccessAsync(experienceId, request.WorkerId, cancellationToken);
        var shift = await db.WorkerReportInfos.SingleOrDefaultAsync(
            s => s.ExperienceId == experienceId && s.WorkerId == request.WorkerId, cancellationToken);
        if (shift == null)
        {
            if (!request.TimeStart.HasValue)
                throw new NotFoundException("WorkerReportInfo", request.WorkerId.ToString());
            shift = new Domain.WorkerReportInfo { ExperienceId = experienceId, WorkerId = request.WorkerId };
            db.WorkerReportInfos.Add(shift);
        }
        if (request.TimeStart.HasValue) shift.TimeStart = request.TimeStart.Value;
        if (request.HasTimeEnd) shift.TimeEnd = request.TimeEnd;
        var downtimes = await db.WorkerDowntimes.Where(d => d.ExperienceId == experienceId && d.WorkerId == request.WorkerId)
            .ToListAsync(cancellationToken);
        WorkerShiftRules.FitDowntimes(shift, downtimes);
        await db.SaveChangesAsync(cancellationToken);
        await WorkerShiftRules.CommitAsync(db, transaction, cancellationToken);
    }
}
