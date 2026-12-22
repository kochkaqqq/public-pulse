namespace Application.Interfaces;

public interface IWorkerShiftAccess
{
    // Returns the effective worker filter; null is allowed only for management list queries.
    Task<int?> EnsureAccessAsync(int experienceId, int? workerId, CancellationToken cancellationToken);
}
