using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Office.DataBase.Configuration
{
	public class WorkerEntityConfiguration : IEntityTypeConfiguration<Worker>
	{
		public void Configure(EntityTypeBuilder<Worker> builder)
		{

			builder.HasKey(w => w.WorkerId);

			builder.Property(w => w.WorkerId)
				.UseIdentityColumn()
				.HasIdentityOptions(startValue: 37);

			builder
				.HasIndex(e => e.Name)
				.IsUnique(false);

			builder
				.Property(e => e.Name)
				.HasMaxLength(128);

			builder.Property(x => x.AdminId).IsConcurrencyToken();
			builder.HasIndex(x => x.AdminId).IsUnique().HasFilter("\"AdminId\" IS NOT NULL");

			builder
				.HasOne(w => w.Admin)
				.WithMany()
				.HasForeignKey(w => w.AdminId)
				.OnDelete(DeleteBehavior.SetNull);
		}
	}
}
