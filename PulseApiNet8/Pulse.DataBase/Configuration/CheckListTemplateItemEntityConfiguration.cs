using Domain;
using Domain.enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Pulse.DataBase.Configuration
{
    public class CheckListTemplateItemEntityConfiguration : IEntityTypeConfiguration<CheckListTemplateItem>
    {
        public void Configure(EntityTypeBuilder<CheckListTemplateItem> builder)
        {
            builder.ToTable("CheckListTemplateItem");

            builder.HasKey(i => i.CheckListTemplateItemId);

            builder.Property(i => i.Name)
                .HasMaxLength(255)
                .IsRequired();

            builder.Property(i => i.ValueType)
                .HasConversion<string>()
                .HasMaxLength(20)
                .IsRequired();
        }
    }
}