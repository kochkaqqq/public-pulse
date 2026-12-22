using Application.Exceptions;
using Application.Interfaces;
using Application.WorkerDowntimes;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.WorkerReportInfo.Commands.AddWorkerReportInfo;

public class AddWorkerReportInfoCommandHandler(IDbContext db, IWorkerShiftAccess access) : IRequestHandler<AddWorkerReportInfoCommand, Unit>
{
    public async Task<Unit> Handle(AddWorkerReportInfoCommand request, CancellationToken cancellationToken)
    {
        WorkerShiftRules.ValidateIds(request.ExperienceId, request.WorkerId);
        WorkerShiftRules.ValidateLocalTime(request.TimeStart);
        await using var transaction = await WorkerShiftRules.LockExperienceAsync(db, request.ExperienceId, cancellationToken);
        await access.EnsureAccessAsync(request.ExperienceId, request.WorkerId, cancellationToken);
        if (!await db.Experiences.AnyAsync(e => e.ExperienceId == request.ExperienceId
                && e.Workers.Any(w => w.WorkerId == request.WorkerId), cancellationToken))
            throw new NoAccessException("Работник не назначен на выезд.");
        var shift = await db.WorkerReportInfos.SingleOrDefaultAsync(
            s => s.ExperienceId == request.ExperienceId && s.WorkerId == request.WorkerId, cancellationToken);
        if (shift == null)
        {
            shift = new Domain.WorkerReportInfo { ExperienceId = request.ExperienceId, WorkerId = request.WorkerId };
            db.WorkerReportInfos.Add(shift);
        }
        shift.TimeStart = request.TimeStart;
        if (request.Latitude != null) shift.Latitude = request.Latitude;
        if (request.Longitude != null) shift.Longitude = request.Longitude;
        if (!string.IsNullOrWhiteSpace(request.Location)) shift.Location = request.Location;
        var downtimes = await db.WorkerDowntimes.Where(d => d.ExperienceId == request.ExperienceId && d.WorkerId == request.WorkerId)
            .ToListAsync(cancellationToken);
        WorkerShiftRules.FitDowntimes(shift, downtimes);
        await db.SaveChangesAsync(cancellationToken);
        await WorkerShiftRules.CommitAsync(db, transaction, cancellationToken);
        return Unit.Value;
    }
}
