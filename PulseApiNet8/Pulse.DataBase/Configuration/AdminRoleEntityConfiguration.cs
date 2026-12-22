using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Office.DataBase.Configuration
{
    class AdminRoleEntityConfiguration : IEntityTypeConfiguration<AdminRole>
    {
        public void Configure(EntityTypeBuilder<AdminRole> builder)
        {
            builder.HasKey(ar => new { ar.AdminId, ar.RoleId });

            builder
                .HasOne(ar => ar.Admin)
                .WithMany(a => a.AdminRoles)
                .HasForeignKey(ar => ar.AdminId)
                .OnDelete(DeleteBehavior.Cascade);

            builder
                .HasOne(ar => ar.Role)
                .WithMany(r => r.AdminRoles)
                .HasForeignKey(ar => ar.RoleId)
                .OnDelete(DeleteBehavior.Cascade);
        }
    }
}
