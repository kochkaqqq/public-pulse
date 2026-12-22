using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Office.DataBase.Configuration;

public sealed class ExperienceWorkAssessmentConfiguration : IEntityTypeConfiguration<ExperienceWorkAssessment>
{
    public void Configure(EntityTypeBuilder<ExperienceWorkAssessment> builder)
    {
        builder.HasKey(x => x.ExperienceId);
        builder.HasOne<Experience>().WithOne(x => x.WorkAssessment)
            .HasForeignKey<ExperienceWorkAssessment>(x => x.ExperienceId);
        builder.HasMany(x => x.Reasons).WithOne().HasForeignKey(x => x.ExperienceId);
    }
}

public sealed class ExperienceWorkAssessmentReasonConfiguration : IEntityTypeConfiguration<ExperienceWorkAssessmentReason>
{
    public void Configure(EntityTypeBuilder<ExperienceWorkAssessmentReason> builder)
    {
        builder.HasKey(x => new { x.ExperienceId, x.Type });
        builder.ToTable("ExperienceWorkAssessmentReasons");
    }
}
