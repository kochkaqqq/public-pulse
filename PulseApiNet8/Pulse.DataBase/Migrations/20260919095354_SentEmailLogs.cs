using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Pulse.DataBase.Migrations
{
    /// <inheritdoc />
    public partial class SentEmailLogs : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "ExperienceEmailLogs",
                schema: "public",
                columns: table => new
                {
                    ExperienceEmailLogId = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    ExperienceId = table.Column<int>(type: "integer", nullable: false),
                    SentAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false),
                    ManagerId = table.Column<int>(type: "integer", nullable: true),
                    RecipientEmail = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    RecipientName = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ExperienceEmailLogs", x => x.ExperienceEmailLogId);
                    table.ForeignKey(
                        name: "FK_ExperienceEmailLogs_Experiences_ExperienceId",
                        column: x => x.ExperienceId,
                        principalSchema: "public",
                        principalTable: "Experiences",
                        principalColumn: "ExperienceId",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_ExperienceEmailLogs_Managers_ManagerId",
                        column: x => x.ManagerId,
                        principalSchema: "public",
                        principalTable: "Managers",
                        principalColumn: "ManagerId",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ExperienceEmailLogs_ExperienceId",
                schema: "public",
                table: "ExperienceEmailLogs",
                column: "ExperienceId");

            migrationBuilder.CreateIndex(
                name: "IX_ExperienceEmailLogs_ManagerId",
                schema: "public",
                table: "ExperienceEmailLogs",
                column: "ManagerId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ExperienceEmailLogs",
                schema: "public");
        }
    }
}
