using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Pulse.DataBase.Configuration
{
    public class AdditionalWorkEntityConfiguration : IEntityTypeConfiguration<AdditionalWork>
    {
        public void Configure(EntityTypeBuilder<AdditionalWork> builder)
        {
            builder.ToTable("AdditionalWorks");

            builder.HasKey(a => a.AdditionalWorkId);

            builder.HasOne(a => a.Experience)
                .WithOne(e => e.AdditionalWork)
                .HasForeignKey<AdditionalWork>(a => a.ExperienceId)
                .OnDelete(DeleteBehavior.Cascade);
        }
    }
}
