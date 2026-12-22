using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using System.Text.Json;

namespace Pulse.DataBase.Configuration
{
    public class ExperienceCheckListEntityConfiguration : IEntityTypeConfiguration<ExperienceCheckList>
    {
        public void Configure(EntityTypeBuilder<ExperienceCheckList> builder)
        {
            builder.ToTable("ExperienceCheckList");

            builder.HasKey(c => c.CheckListId);

            builder.Property(c => c.EquipmentWorkedCount)
                .HasDefaultValue(0);

            builder.Property(c => c.EquipmentNames)
                .HasConversion(
                    v => JsonSerializer.Serialize(v ?? new List<string>(), (JsonSerializerOptions?)null),
                    v => string.IsNullOrWhiteSpace(v)
                        ? new List<string>()
                        : (JsonSerializer.Deserialize<List<string>>(v, (JsonSerializerOptions?)null) ?? new List<string>())
                )
                .HasColumnType("text");

            builder.HasOne(c => c.Experience)
                .WithOne(e => e.CheckList)
                .HasForeignKey<ExperienceCheckList>(c => c.ExperienceId)
                .OnDelete(DeleteBehavior.Cascade);

            builder.HasMany(c => c.Items)
                .WithOne(i => i.CheckList)
                .HasForeignKey(i => i.CheckListId)
                .OnDelete(DeleteBehavior.Cascade);
        }
    }
}