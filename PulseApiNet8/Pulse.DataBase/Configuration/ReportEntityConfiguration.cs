using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using System.Text.Json;

namespace Office.DataBase.Configuration
{
	public class ReportEntityConfiguration : IEntityTypeConfiguration<Report>
	{
		public void Configure(EntityTypeBuilder<Report> builder)
		{
			builder.HasQueryFilter(r => !r.IsArchive);

			builder.Property(r => r.MediaIds)
				.HasConversion(
					m => JsonSerializer.Serialize(m ?? Array.Empty<string>(), (JsonSerializerOptions?)null),
					m => string.IsNullOrWhiteSpace(m)
						? Array.Empty<string>()
						: (JsonSerializer.Deserialize<string[]>(m, (JsonSerializerOptions?)null) ?? Array.Empty<string>())
				);

			builder.Property(r => r.MediaIds)
				.HasColumnType("text");

			builder.Property(r => r.Date)
				.HasColumnType("date")
				.IsRequired();

			builder.Property(r => r.UpdateOn)
				.HasColumnType("date");

			builder.Property(r => r.FollowUpExperienceCreated)
				.HasDefaultValue(false);

			builder.HasOne(r => r.Experience).WithOne(e => e.Report).HasForeignKey<Report>(r => r.ExperienceId);
		}
	}
}
