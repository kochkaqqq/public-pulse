using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace Office.DataBase.Configuration
{
	public class ManagerEntityConfiguration : IEntityTypeConfiguration<Manager>
	{
		public void Configure(EntityTypeBuilder<Manager> builder)
		{

			builder
				.HasIndex(m => m.Name)
				.IsUnique(false);

			builder
				.Property(m => m.Name)
				.HasMaxLength(128);

			builder
				.Property(m => m.Description)
				.HasMaxLength(256);

			builder.Property(x => x.AdminId).IsConcurrencyToken();
			builder.HasIndex(x => x.AdminId).IsUnique().HasFilter("\"AdminId\" IS NOT NULL");

			builder
				.HasOne(m => m.Admin)
				.WithMany()
				.HasForeignKey(m => m.AdminId)
				.OnDelete(DeleteBehavior.SetNull);
		}
	}
}
