using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Office.DataBase.Configuration
{
    class PlannedMaintenanceItemEntityConfiguration : IEntityTypeConfiguration<PlannedMaintenanceItem>
    {
        public void Configure(EntityTypeBuilder<PlannedMaintenanceItem> builder)
        {
            builder.HasKey(i => i.PlannedMaintenanceItemId);

            builder.Property(i => i.PlannedMaintenanceItemId)
                .UseIdentityColumn();

            builder.Property(i => i.Month)
                .IsRequired();

            builder.Property(i => i.WorkDescription)
                .IsRequired();

            builder.HasIndex(i => new { i.PlannedMaintenanceId, i.Month })
                .IsUnique();
        }
    }
}
