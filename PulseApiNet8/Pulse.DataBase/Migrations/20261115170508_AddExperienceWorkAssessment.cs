using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Pulse.DataBase.Migrations
{
    /// <inheritdoc />
    public partial class AddExperienceWorkAssessment : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "DifficultyRating",
                schema: "public",
                table: "ReportReviews");

            migrationBuilder.DropColumn(
                name: "DisciplineRating",
                schema: "public",
                table: "ReportReviews");

            migrationBuilder.DropColumn(
                name: "ProductivityRating",
                schema: "public",
                table: "ReportReviews");

            migrationBuilder.CreateTable(
                name: "ExperienceWorkAssessments",
                schema: "public",
                columns: table => new
                {
                    ExperienceId = table.Column<int>(type: "integer", nullable: false),
                    HasRemarks = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ExperienceWorkAssessments", x => x.ExperienceId);
                    table.ForeignKey(
                        name: "FK_ExperienceWorkAssessments_Experiences_ExperienceId",
                        column: x => x.ExperienceId,
                        principalSchema: "public",
                        principalTable: "Experiences",
                        principalColumn: "ExperienceId",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ExperienceWorkAssessmentReasons",
                schema: "public",
                columns: table => new
                {
                    ExperienceId = table.Column<int>(type: "integer", nullable: false),
                    Type = table.Column<int>(type: "integer", nullable: false),
                    WorkerIds = table.Column<int[]>(type: "integer[]", nullable: false),
                    OtherText = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ExperienceWorkAssessmentReasons", x => new { x.ExperienceId, x.Type });
                    table.ForeignKey(
                        name: "FK_ExperienceWorkAssessmentReasons_ExperienceWorkAssessments_E~",
                        column: x => x.ExperienceId,
                        principalSchema: "public",
                        principalTable: "ExperienceWorkAssessments",
                        principalColumn: "ExperienceId",
                        onDelete: ReferentialAction.Cascade);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ExperienceWorkAssessmentReasons",
                schema: "public");

            migrationBuilder.DropTable(
                name: "ExperienceWorkAssessments",
                schema: "public");

            migrationBuilder.AddColumn<int>(
                name: "DifficultyRating",
                schema: "public",
                table: "ReportReviews",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "DisciplineRating",
                schema: "public",
                table: "ReportReviews",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "ProductivityRating",
                schema: "public",
                table: "ReportReviews",
                type: "integer",
                nullable: false,
                defaultValue: 0);
        }
    }
}
