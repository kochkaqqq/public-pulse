using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Pulse.DataBase.Migrations
{
    /// <inheritdoc />
    public partial class PlannedMaintenance : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<DateTime>(
                name: "FinishedAt",
                schema: "public",
                table: "Requests",
                type: "timestamp without time zone",
                nullable: true,
                oldClrType: typeof(DateTime),
                oldType: "datetime2",
                oldNullable: true);

            migrationBuilder.AlterColumn<DateTime>(
                name: "ClosedByActAt",
                schema: "public",
                table: "Requests",
                type: "timestamp without time zone",
                nullable: true,
                oldClrType: typeof(DateTime),
                oldType: "datetime2",
                oldNullable: true);

            migrationBuilder.CreateTable(
                name: "PlannedMaintenances",
                schema: "public",
                columns: table => new
                {
                    PlannedMaintenanceId = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    ClientId = table.Column<int>(type: "integer", nullable: false),
                    Year = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PlannedMaintenances", x => x.PlannedMaintenanceId);
                    table.ForeignKey(
                        name: "FK_PlannedMaintenances_Clients_ClientId",
                        column: x => x.ClientId,
                        principalSchema: "public",
                        principalTable: "Clients",
                        principalColumn: "ClientId",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "PlannedMaintenanceItems",
                schema: "public",
                columns: table => new
                {
                    PlannedMaintenanceItemId = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    PlannedMaintenanceId = table.Column<int>(type: "integer", nullable: false),
                    Month = table.Column<int>(type: "integer", nullable: false),
                    WorkDescription = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PlannedMaintenanceItems", x => x.PlannedMaintenanceItemId);
                    table.ForeignKey(
                        name: "FK_PlannedMaintenanceItems_PlannedMaintenances_PlannedMaintena~",
                        column: x => x.PlannedMaintenanceId,
                        principalSchema: "public",
                        principalTable: "PlannedMaintenances",
                        principalColumn: "PlannedMaintenanceId",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_PlannedMaintenanceItems_PlannedMaintenanceId_Month",
                schema: "public",
                table: "PlannedMaintenanceItems",
                columns: new[] { "PlannedMaintenanceId", "Month" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PlannedMaintenances_ClientId_Year",
                schema: "public",
                table: "PlannedMaintenances",
                columns: new[] { "ClientId", "Year" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PlannedMaintenanceItems",
                schema: "public");

            migrationBuilder.DropTable(
                name: "PlannedMaintenances",
                schema: "public");

            migrationBuilder.AlterColumn<DateTime>(
                name: "FinishedAt",
                schema: "public",
                table: "Requests",
                type: "datetime2",
                nullable: true,
                oldClrType: typeof(DateTime),
                oldType: "timestamp without time zone",
                oldNullable: true);

            migrationBuilder.AlterColumn<DateTime>(
                name: "ClosedByActAt",
                schema: "public",
                table: "Requests",
                type: "datetime2",
                nullable: true,
                oldClrType: typeof(DateTime),
                oldType: "timestamp without time zone",
                oldNullable: true);
        }
    }
}
