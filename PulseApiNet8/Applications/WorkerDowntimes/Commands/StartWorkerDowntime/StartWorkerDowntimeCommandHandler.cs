using Application.Exceptions;
using Application.Interfaces;
using Application.WorkerDowntimes.DTO;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.WorkerDowntimes.Commands.StartWorkerDowntime;

public class StartWorkerDowntimeCommandHandler(IDbContext db, IWorkerShiftAccess access)
    : IRequestHandler<StartWorkerDowntimeCommand, WorkerDowntimeDTO>
{
    public async Task<WorkerDowntimeDTO> Handle(StartWorkerDowntimeCommand request, CancellationToken cancellationToken)
    {
        WorkerShiftRules.ValidateIds(request.ExperienceId, request.WorkerId);
        await using var transaction = await WorkerShiftRules.LockExperienceAsync(db, request.ExperienceId, cancellationToken);
        await access.EnsureAccessAsync(request.ExperienceId, request.WorkerId, cancellationToken);
        var shift = await db.WorkerReportInfos.SingleOrDefaultAsync(
            s => s.ExperienceId == request.ExperienceId && s.WorkerId == request.WorkerId, cancellationToken)
            ?? throw new NotFoundException("WorkerReportInfo", request.WorkerId.ToString());
        if (shift.TimeStart == default || shift.TimeEnd.HasValue)
            throw new ArgumentException("Простой можно начать только в начатой незавершённой смене.");
        var downtimes = await db.WorkerDowntimes.Where(
            d => d.ExperienceId == request.ExperienceId && d.WorkerId == request.WorkerId).ToListAsync(cancellationToken);
        var active = downtimes.FirstOrDefault(d => !d.TimeEnd.HasValue);
        if (active != null)
        {
            await WorkerShiftRules.CommitAsync(db, transaction, cancellationToken);
            return WorkerDowntimeDTO.FromEntity(active);
        }
        var start = request.TimeStart ?? DateTime.Now;
        WorkerShiftRules.ValidateLocalTime(start);
        // An open interval extends indefinitely: it cannot start before the end of any history interval.
        if (start < shift.TimeStart || downtimes.Any(d => d.TimeEnd > start))
            throw new ArgumentException("Начало простоя выходит за границы смены или пересекает другой простой.");
        var downtime = new WorkerDowntime
        {
            ExperienceId = request.ExperienceId,
            WorkerId = request.WorkerId,
            TimeStart = start,
            Reason = string.IsNullOrWhiteSpace(request.Reason) ? "Простой" : request.Reason.Trim(),
            Comment = request.Comment?.Trim(),
            CreatedAt = DateTime.Now
        };
        db.WorkerDowntimes.Add(downtime);
        await db.SaveChangesAsync(cancellationToken);
        await WorkerShiftRules.CommitAsync(db, transaction, cancellationToken);
        return WorkerDowntimeDTO.FromEntity(downtime);
    }
}
