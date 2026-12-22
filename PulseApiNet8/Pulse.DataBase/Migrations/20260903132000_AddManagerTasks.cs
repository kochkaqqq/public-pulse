using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Pulse.DataBase.Migrations
{
    /// <inheritdoc />
    public partial class AddManagerTasks : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "ManagerTasks",
                schema: "public",
                columns: table => new
                {
                    ManagerTaskId = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    CreatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false),
                    Deadline = table.Column<DateTime>(type: "timestamp without time zone", nullable: false),
                    CreatorManagerId = table.Column<int>(type: "integer", nullable: false),
                    AssigneeManagerId = table.Column<int>(type: "integer", nullable: false),
                    DesiredResult = table.Column<string>(type: "text", nullable: true),
                    Text = table.Column<string>(type: "text", nullable: false),
                    IsCompleted = table.Column<bool>(type: "boolean", nullable: false),
                    CompletedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    IsArchive = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ManagerTasks", x => x.ManagerTaskId);
                    table.ForeignKey(
                        name: "FK_ManagerTasks_Managers_CreatorManagerId",
                        column: x => x.CreatorManagerId,
                        principalSchema: "public",
                        principalTable: "Managers",
                        principalColumn: "ManagerId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ManagerTasks_Managers_AssigneeManagerId",
                        column: x => x.AssigneeManagerId,
                        principalSchema: "public",
                        principalTable: "Managers",
                        principalColumn: "ManagerId",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ManagerTasks_AssigneeManagerId",
                schema: "public",
                table: "ManagerTasks",
                column: "AssigneeManagerId");

            migrationBuilder.CreateIndex(
                name: "IX_ManagerTasks_CreatorManagerId",
                schema: "public",
                table: "ManagerTasks",
                column: "CreatorManagerId");

            migrationBuilder.CreateIndex(
                name: "IX_ManagerTasks_Deadline",
                schema: "public",
                table: "ManagerTasks",
                column: "Deadline");

            migrationBuilder.CreateIndex(
                name: "IX_ManagerTasks_IsCompleted",
                schema: "public",
                table: "ManagerTasks",
                column: "IsCompleted");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ManagerTasks",
                schema: "public");
        }
    }
}
