using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Pulse.DataBase.Migrations
{
    /// <inheritdoc />
    public partial class AddCheckLists : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "CheckListTemplate",
                schema: "public",
                columns: table => new
                {
                    CheckListTemplateId = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Name = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CheckListTemplate", x => x.CheckListTemplateId);
                });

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
                name: "CheckListTemplateItem",
                schema: "public",
                columns: table => new
                {
                    CheckListTemplateItemId = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    CheckListTemplateId = table.Column<int>(type: "integer", nullable: false),
                    Name = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: false),
                    ValueType = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CheckListTemplateItem", x => x.CheckListTemplateItemId);
                    table.ForeignKey(
                        name: "FK_CheckListTemplateItem_CheckListTemplate_CheckListTemplateId",
                        column: x => x.CheckListTemplateId,
                        principalSchema: "public",
                        principalTable: "CheckListTemplate",
                        principalColumn: "CheckListTemplateId",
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
                    ValueType = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Value = table.Column<string>(type: "text", nullable: true)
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
                name: "IX_CheckListTemplateItem_CheckListTemplateId",
                schema: "public",
                table: "CheckListTemplateItem",
                column: "CheckListTemplateId");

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

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "CheckListTemplateItem",
                schema: "public");

            migrationBuilder.DropTable(
                name: "ReportCheckListItem",
                schema: "public");

            migrationBuilder.DropTable(
                name: "CheckListTemplate",
                schema: "public");

            migrationBuilder.DropTable(
                name: "ReportCheckList",
                schema: "public");
        }
    }
}
