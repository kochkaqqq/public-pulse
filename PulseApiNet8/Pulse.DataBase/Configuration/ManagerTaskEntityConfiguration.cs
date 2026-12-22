using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Office.DataBase.Configuration
{
    public class ManagerTaskEntityConfiguration : IEntityTypeConfiguration<ManagerTask>
    {
        public void Configure(EntityTypeBuilder<ManagerTask> builder)
        {
            builder.HasKey(mt => mt.ManagerTaskId);

            builder.HasOne(mt => mt.CreatorManager)
                .WithMany()
                .HasForeignKey(mt => mt.CreatorManagerId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.HasOne(mt => mt.AssigneeManager)
                .WithMany()
                .HasForeignKey(mt => mt.AssigneeManagerId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.HasQueryFilter(mt => !mt.IsArchive);

            builder.HasIndex(mt => mt.AssigneeManagerId);
            builder.HasIndex(mt => mt.Deadline);
            builder.HasIndex(mt => mt.IsCompleted);
        }
    }
}
