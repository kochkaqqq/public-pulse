using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Pulse.DataBase.Migrations
{
    /// <inheritdoc />
    public partial class AddReportReviewRatings : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.RenameColumn(
                name: "Rating",
                schema: "public",
                table: "ReportReviews",
                newName: "DisciplineRating");

            migrationBuilder.AddColumn<int>(
                name: "ProductivityRating",
                schema: "public",
                table: "ReportReviews",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "DifficultyRating",
                schema: "public",
                table: "ReportReviews",
                type: "integer",
                nullable: false,
                defaultValue: 0);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "DifficultyRating",
                schema: "public",
                table: "ReportReviews");

            migrationBuilder.DropColumn(
                name: "ProductivityRating",
                schema: "public",
                table: "ReportReviews");

            migrationBuilder.RenameColumn(
                name: "DisciplineRating",
                schema: "public",
                table: "ReportReviews",
                newName: "Rating");
        }
    }
}
