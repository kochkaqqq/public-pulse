using Domain;
using Domain.enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using System.Text.Json;

namespace Pulse.DataBase.Configuration
{
    public class ExperienceCheckListItemEntityConfiguration : IEntityTypeConfiguration<ExperienceCheckListItem>
    {
        public void Configure(EntityTypeBuilder<ExperienceCheckListItem> builder)
        {
            builder.ToTable("ExperienceCheckListItem");

            builder.HasKey(i => i.CheckListItemId);

            builder.Property(i => i.Name)
                .HasMaxLength(255)
                .IsRequired();

            builder.Property(i => i.ValueType)
                .HasConversion<string>()
                .HasMaxLength(20)
                .IsRequired();

            builder.Property(i => i.Value)
                .HasColumnType("text");

            builder.Property(i => i.Notes)
                .HasColumnType("text");

            builder.Property(i => i.EquipmentValues)
                .HasConversion(
                    v => JsonSerializer.Serialize(v ?? new List<string?>(), (JsonSerializerOptions?)null),
                    v => string.IsNullOrWhiteSpace(v)
                        ? new List<string?>()
                        : (JsonSerializer.Deserialize<List<string?>>(v, (JsonSerializerOptions?)null) ?? new List<string?>())
                )
                .HasColumnType("text");
        }
    }
}