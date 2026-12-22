using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Office.DataBase.Configuration
{
    public class ExperienceEmailLogEntityConfiguration : IEntityTypeConfiguration<ExperienceEmailLog>
    {
        public void Configure(EntityTypeBuilder<ExperienceEmailLog> builder)
        {
            builder.ToTable("ExperienceEmailLogs");

            builder.HasKey(el => el.ExperienceEmailLogId);

            builder.HasOne(el => el.Experience)
                .WithMany(e => e.EmailLogs)
                .HasForeignKey(el => el.ExperienceId)
                .OnDelete(DeleteBehavior.Cascade);

            builder.HasOne(el => el.Manager)
                .WithMany()
                .HasForeignKey(el => el.ManagerId)
                .OnDelete(DeleteBehavior.SetNull);

            builder.Property(el => el.RecipientEmail)
                .HasMaxLength(256)
                .IsRequired();

            builder.Property(el => el.RecipientName)
                .HasMaxLength(256);

            builder.HasIndex(el => el.ExperienceId);
        }
    }
}
