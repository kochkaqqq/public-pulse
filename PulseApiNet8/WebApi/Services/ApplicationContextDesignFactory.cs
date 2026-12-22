using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Office.DataBase;

namespace WebApi.Services;

// EF tooling must not execute Program's startup migration or use application secrets.
public sealed class ApplicationContextDesignFactory : IDesignTimeDbContextFactory<ApplicationContext>
{
    public ApplicationContext CreateDbContext(string[] args)
    {
        var connection = Environment.GetEnvironmentVariable("PULSE_EF_CONNECTION")
            ?? throw new InvalidOperationException("Set PULSE_EF_CONNECTION for EF tooling. Use an isolated local database for migration generation.");
        AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);
        return new(new DbContextOptionsBuilder<ApplicationContext>().UseNpgsql(connection).Options);
    }
}
