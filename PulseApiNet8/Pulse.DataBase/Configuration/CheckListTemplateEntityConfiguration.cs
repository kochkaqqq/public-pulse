using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Pulse.DataBase.Configuration
{
    public class CheckListTemplateEntityConfiguration : IEntityTypeConfiguration<CheckListTemplate>
    {
        public void Configure(EntityTypeBuilder<CheckListTemplate> builder)
        {
            builder.ToTable("CheckListTemplate");

            builder.HasKey(t => t.CheckListTemplateId);

            builder.Property(t => t.Name)
                .HasMaxLength(255)
                .IsRequired();

            builder.HasMany(t => t.Items)
                .WithOne(i => i.CheckListTemplate)
                .HasForeignKey(i => i.CheckListTemplateId)
                .OnDelete(DeleteBehavior.Cascade);
        }
    }
}