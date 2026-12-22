using Domain;
using Domain.enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Office.DataBase.Configuration
{
	public class ExperienceEntityConfiguration : IEntityTypeConfiguration<Experience>
	{
		public void Configure(EntityTypeBuilder<Experience> builder)
		{
			builder.HasQueryFilter(e => !e.IsArchive);

			builder.HasKey(e => e.ExperienceId);

			builder.Property(e => e.ExperienceId)
				.UseIdentityColumn()
				.HasIdentityOptions(startValue: 2124);

			builder.Property(e => e.Date)
				.HasColumnType("date")
				.IsRequired();

			builder.Property(e => e.DifficultyType)
				.HasDefaultValue(ExperienceDifficultyType.NoSurcharge)
				.HasSentinel(ExperienceDifficultyType.NoSurcharge);

			builder.Property(e => e.IsSubcontractWork).HasDefaultValue(false);

			builder
				.HasMany(e => e.Workers)
				.WithMany(w => w.Experiencies);

			builder.HasOne(e => e.Report).WithOne(r => r.Experience).HasForeignKey<Experience>(e => e.ReportId);
		}
	}
}
