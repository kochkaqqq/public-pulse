using Application.Exceptions;
using Application.Interfaces;
using Application.WorkerDowntimes.DTO;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.WorkerDowntimes.Commands.EndWorkerDowntime;

public class EndWorkerDowntimeCommandHandler(IDbContext db, IWorkerShiftAccess access)
    : IRequestHandler<EndWorkerDowntimeCommand, WorkerDowntimeDTO?>
{
    public async Task<WorkerDowntimeDTO?> Handle(EndWorkerDowntimeCommand request, CancellationToken cancellationToken)
    {
        WorkerShiftRules.ValidateIds(request.ExperienceId, request.WorkerId);
        if (request.DowntimeId is <= 0)
            throw new ArgumentException("Идентификатор простоя должен быть положительным.");
        await using var transaction = await WorkerShiftRules.LockExperienceAsync(db, request.ExperienceId, cancellationToken);
        await access.EnsureAccessAsync(request.ExperienceId, request.WorkerId, cancellationToken);
        var query = db.WorkerDowntimes.Where(d => d.ExperienceId == request.ExperienceId && d.WorkerId == request.WorkerId);
        var downtime = await (request.DowntimeId.HasValue
            ? query.Where(d => d.Id == request.DowntimeId.Value)
            : query.Where(d => d.TimeEnd == null)).OrderByDescending(d => d.TimeStart).FirstOrDefaultAsync(cancellationToken);
        if (downtime == null || downtime.TimeEnd.HasValue)
        {
            await WorkerShiftRules.CommitAsync(db, transaction, cancellationToken);
            return downtime == null ? null : WorkerDowntimeDTO.FromEntity(downtime);
        }
        var shift = await db.WorkerReportInfos.SingleAsync(
            s => s.ExperienceId == request.ExperienceId && s.WorkerId == request.WorkerId, cancellationToken);
        var end = request.TimeEnd ?? DateTime.Now;
        WorkerShiftRules.ValidateLocalTime(end);
        if (end < downtime.TimeStart || downtime.TimeStart < shift.TimeStart || (shift.TimeEnd.HasValue && end > shift.TimeEnd))
            throw new ArgumentException("Окончание простоя выходит за границы интервала или смены.");
        if (await query.AnyAsync(d => d.Id != downtime.Id && d.TimeStart < end
                && (d.TimeEnd == null || d.TimeEnd > downtime.TimeStart), cancellationToken))
            throw new ArgumentException("Интервал пересекает другой простой.");
        downtime.TimeEnd = end;
        await db.SaveChangesAsync(cancellationToken);
        await WorkerShiftRules.CommitAsync(db, transaction, cancellationToken);
        return WorkerDowntimeDTO.FromEntity(downtime);
    }
}
