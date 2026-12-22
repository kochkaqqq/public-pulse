using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Pulse.DataBase.Configuration
{
    public class WorkerReportInfoEntityConfiguration : IEntityTypeConfiguration<WorkerReportInfo>
    {
        public void Configure(EntityTypeBuilder<WorkerReportInfo> builder)
        {
            builder.ToTable("WorkerReportInfo");

            builder.HasKey(wri => new { wri.ExperienceId, wri.WorkerId });

            builder.HasOne(wri => wri.Experience)
                .WithMany(e => e.WorkerReportInfos)
                .HasForeignKey(wri => wri.ExperienceId)
                .OnDelete(DeleteBehavior.Cascade);

            builder.HasOne(wri => wri.Worker)
                .WithMany(w => w.WorkerReportInfos)
                .HasForeignKey(wri => wri.WorkerId);
        }
    }
}
