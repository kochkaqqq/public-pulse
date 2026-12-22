using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Pulse.DataBase.Configuration
{
    public class WorkerDowntimeEntityConfiguration : IEntityTypeConfiguration<WorkerDowntime>
    {
        public void Configure(EntityTypeBuilder<WorkerDowntime> builder)
        {
            builder.ToTable("WorkerDowntime");

            builder.HasKey(wd => wd.Id);

            builder.Property(wd => wd.Reason).IsRequired();
            builder.Property(wd => wd.TimeStart).HasColumnType("timestamp without time zone");
            builder.Property(wd => wd.TimeEnd).HasColumnType("timestamp without time zone");
            builder.Property(wd => wd.CreatedAt).HasColumnType("timestamp without time zone");

            builder.HasOne(wd => wd.WorkerReportInfo)
                .WithMany(wri => wri.Downtimes)
                .HasForeignKey(wd => new { wd.ExperienceId, wd.WorkerId })
                .OnDelete(DeleteBehavior.Cascade);
        }
    }
}
