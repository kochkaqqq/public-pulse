using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Office.DataBase.Configuration
{
    class AdminEntityConfiguration : IEntityTypeConfiguration<Admin>
    {
        public void Configure(EntityTypeBuilder<Admin> builder)
        {
            builder.HasKey(a => a.AdminId);
            builder.Property(a => a.SessionVersion).IsConcurrencyToken();

            builder.Property(a => a.Login)
                .IsRequired()
                .HasMaxLength(64);

            builder.Property(a => a.PasswordHash)
                .IsRequired()
                .HasMaxLength(256);

            builder.Property(a => a.CreatedAt)
                .HasDefaultValueSql("CURRENT_TIMESTAMP");

            builder.HasIndex(a => a.Login)
                .IsUnique();
        }
    }
}
