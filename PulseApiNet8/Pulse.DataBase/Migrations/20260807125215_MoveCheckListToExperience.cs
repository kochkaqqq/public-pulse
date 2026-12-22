using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Pulse.DataBase.Migrations
{
    /// <inheritdoc />
    public partial class MoveCheckListToExperience : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ReportCheckListItem",
                schema: "public");

            migrationBuilder.DropTable(
                name: "ReportCheckList",
                schema: "public");

            migrationBuilder.CreateTable(
                name: "ExperienceCheckList",
                schema: "public",
                columns: table => new
                {
                    CheckListId = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    ExperienceId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ExperienceCheckList", x => x.CheckListId);
                    table.ForeignKey(
                        name: "FK_ExperienceCheckList_Experiences_ExperienceId",
                        column: x => x.ExperienceId,
                        principalSchema: "public",
                        principalTable: "Experiences",
                        principalColumn: "ExperienceId",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ExperienceCheckListItem",
                schema: "public",
                columns: table => new
                {
                    CheckListItemId = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    CheckListId = table.Column<int>(type: "integer", nullable: false),
                    Name = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: false),
                    ValueType = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Value = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ExperienceCheckListItem", x => x.CheckListItemId);
                    table.ForeignKey(
                        name: "FK_ExperienceCheckListItem_ExperienceCheckList_CheckListId",
                        column: x => x.CheckListId,
                        principalSchema: "public",
                        principalTable: "ExperienceCheckList",
                        principalColumn: "CheckListId",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ExperienceCheckList_ExperienceId",
                schema: "public",
                table: "ExperienceCheckList",
                column: "ExperienceId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ExperienceCheckListItem_CheckListId",
                schema: "public",
                table: "ExperienceCheckListItem",
                column: "CheckListId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ExperienceCheckListItem",
                schema: "public");

            migrationBuilder.DropTable(
                name: "ExperienceCheckList",
                schema: "public");

            migrationBuilder.CreateTable(
                name: "ReportCheckList",
                schema: "public",
                columns: table => new
                {
                    CheckListId = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    ReportId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ReportCheckList", x => x.CheckListId);
                    table.ForeignKey(
                        name: "FK_ReportCheckList_Reports_ReportId",
                        column: x => x.ReportId,
                        principalSchema: "public",
                        principalTable: "Reports",
                        principalColumn: "ReportId",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ReportCheckListItem",
                schema: "public",
                columns: table => new
                {
                    CheckListItemId = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    CheckListId = table.Column<int>(type: "integer", nullable: false),
                    Name = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: false),
                    Value = table.Column<string>(type: "text", nullable: true),
                    ValueType = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ReportCheckListItem", x => x.CheckListItemId);
                    table.ForeignKey(
                        name: "FK_ReportCheckListItem_ReportCheckList_CheckListId",
                        column: x => x.CheckListId,
                        principalSchema: "public",
                        principalTable: "ReportCheckList",
                        principalColumn: "CheckListId",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ReportCheckList_ReportId",
                schema: "public",
                table: "ReportCheckList",
                column: "ReportId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ReportCheckListItem_CheckListId",
                schema: "public",
                table: "ReportCheckListItem",
                column: "CheckListId");
        }
    }
}
