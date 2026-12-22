using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Office.DataBase.Configuration
{
    public class ReportReviewEntityConfiguration : IEntityTypeConfiguration<ReportReview>
    {
        public void Configure(EntityTypeBuilder<ReportReview> builder)
        {
            builder.HasKey(r => r.ReportReviewId);

            builder.Property(r => r.Comment)
                .HasColumnType("text");

            builder.Property(r => r.CreatedAt)
                .HasColumnType("timestamp with time zone");

            builder.HasOne(r => r.Report)
                .WithOne(r => r.ReportReview)
                .HasForeignKey<ReportReview>(r => r.ReportId);
        }
    }
}
