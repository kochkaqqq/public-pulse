using Application.Exceptions;
using Application.Interfaces;
using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace Application.WorkerDowntimes;

public static class WorkerShiftRules
{
    public static async Task CommitAsync(IDbContext db, IDbContextTransaction transaction, CancellationToken cancellationToken)
    {
        await transaction.CommitAsync(cancellationToken);
        await db.NotifyCommittedChangesAsync(cancellationToken);
    }

    public static void ValidateLocalTime(DateTime time)
    {
        if (time == default || time.Kind == DateTimeKind.Utc)
            throw new ArgumentException("Укажите локальное время без часового пояса.");
        // Client wall-clock values carry no timezone and cannot be compared with
        // the server clock. Validate ordering against the same shift's times instead.
    }

    public static void ValidateIds(int experienceId, int workerId)
    {
        if (experienceId <= 0 || workerId <= 0)
            throw new ArgumentException("Идентификаторы выезда и работника должны быть положительными.");
    }

    public static async Task<IDbContextTransaction> LockExperienceAsync(
        IDbContext db, int experienceId, CancellationToken cancellationToken)
    {
        var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        try
        {
            // Every shift/downtime writer takes this lock BEFORE reading shift state.
            // A parent lock also serializes requests when WorkerReportInfo does not exist yet.
            var experiences = await db.Experiences
                .FromSqlInterpolated($"SELECT * FROM public.\"Experiences\" WHERE \"ExperienceId\" = {experienceId} FOR UPDATE")
                .AsNoTracking().ToListAsync(cancellationToken);
            if (experiences.Count == 0)
                throw new NotFoundException(nameof(Experience), experienceId.ToString());
            db.DeferChangeNotifications = true;
            return transaction;
        }
        catch
        {
            await transaction.DisposeAsync();
            throw;
        }
    }

    public static void FitDowntimes(Domain.WorkerReportInfo shift, IEnumerable<WorkerDowntime> downtimes)
    {
        ValidateLocalTime(shift.TimeStart);
        if (shift.TimeEnd.HasValue)
        {
            ValidateLocalTime(shift.TimeEnd.Value);
            if (shift.TimeEnd < shift.TimeStart)
                throw new ArgumentException("Окончание смены не может быть раньше начала.");
        }

        DateTime Clamp(DateTime time) => time < shift.TimeStart ? shift.TimeStart
            : shift.TimeEnd.HasValue && time > shift.TimeEnd.Value ? shift.TimeEnd.Value : time;

        foreach (var downtime in downtimes)
        {
            downtime.TimeStart = Clamp(downtime.TimeStart);
            if (downtime.TimeEnd.HasValue)
                downtime.TimeEnd = Clamp(downtime.TimeEnd.Value);
            else if (shift.TimeEnd.HasValue)
                downtime.TimeEnd = shift.TimeEnd.Value;
        }
    }
}
