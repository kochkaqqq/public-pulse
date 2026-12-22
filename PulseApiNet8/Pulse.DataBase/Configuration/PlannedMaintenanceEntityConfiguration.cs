using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Office.DataBase.Configuration
{
    class PlannedMaintenanceEntityConfiguration : IEntityTypeConfiguration<PlannedMaintenance>
    {
        public void Configure(EntityTypeBuilder<PlannedMaintenance> builder)
        {
            builder.HasKey(pm => pm.PlannedMaintenanceId);

            builder.Property(pm => pm.PlannedMaintenanceId)
                .UseIdentityColumn();

            builder.Property(pm => pm.Year)
                .IsRequired();

            builder.HasIndex(pm => new { pm.ClientId, pm.Year })
                .IsUnique();

            builder
                .HasOne(pm => pm.Client)
                .WithMany(c => c.PlannedMaintenances)
                .HasForeignKey(pm => pm.ClientId)
                .OnDelete(DeleteBehavior.Cascade);

            builder
                .HasMany(pm => pm.Items)
                .WithOne(i => i.PlannedMaintenance)
                .HasForeignKey(i => i.PlannedMaintenanceId)
                .OnDelete(DeleteBehavior.Cascade);
        }
    }
}
