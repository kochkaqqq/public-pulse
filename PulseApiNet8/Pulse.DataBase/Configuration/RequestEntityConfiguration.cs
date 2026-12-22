using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Office.DataBase.Configuration
{
	public class RequestEntityConfiguration : IEntityTypeConfiguration<Request>
	{
		public void Configure(EntityTypeBuilder<Request> builder)
		{
			builder.HasQueryFilter(r => !r.IsArchive);

			builder.HasKey(r => r.RequestId);

			builder.Property(r => r.RequestId)
				.UseIdentityColumn()
				.HasIdentityOptions(startValue: 893);

			builder.HasOne(r => r.Document).WithMany().HasForeignKey(r => r.DocumentId).OnDelete(DeleteBehavior.SetNull);

			builder.HasMany(r => r.Files).WithMany(d => d.Requests);
			builder.HasMany(r => r.Attachments).WithMany()
				.UsingEntity("RequestAttachment");

			builder
				.HasMany(r => r.Children)
				.WithOne(r => r.Parent)
				.HasForeignKey(r => r.ParentId)
				.OnDelete(DeleteBehavior.Restrict);

			builder.Property(r => r.RequestType)
				.HasDefaultValue(Domain.enums.RequestType.Service);

			builder.Property(r => r.FinishedAt)
				.HasColumnType("timestamp without time zone");

			builder.Property(r => r.ClosedByActAt)
				.HasColumnType("timestamp without time zone");

			builder.Property(r => r.Date)
				.HasColumnType("date")
				.IsRequired();
		}
	}
}
