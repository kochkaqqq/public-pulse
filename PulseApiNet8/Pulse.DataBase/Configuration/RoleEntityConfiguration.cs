using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Office.DataBase.Configuration
{
    class RoleEntityConfiguration : IEntityTypeConfiguration<Role>
    {
        public void Configure(EntityTypeBuilder<Role> builder)
        {
            builder.HasKey(r => r.RoleId);

            builder.Property(r => r.Name)
                .IsRequired()
                .HasMaxLength(64);

            builder.Property(r => r.Description)
                .HasMaxLength(256);

            builder.HasIndex(r => r.Name)
                .IsUnique();
        }
    }
}
