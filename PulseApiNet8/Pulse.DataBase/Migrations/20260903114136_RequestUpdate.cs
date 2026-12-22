using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Pulse.DataBase.Migrations
{
    /// <inheritdoc />
    public partial class RequestUpdate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "ClosedByActAt",
                schema: "public",
                table: "Requests",
                type: "timestamp without time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "FinishedAt",
                schema: "public",
                table: "Requests",
                type: "timestamp without time zone",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "Garant",
                schema: "public",
                table: "Requests",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "ParentId",
                schema: "public",
                table: "Requests",
                type: "integer",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Requests_ParentId",
                schema: "public",
                table: "Requests",
                column: "ParentId");

            migrationBuilder.AddForeignKey(
                name: "FK_Requests_Requests_ParentId",
                schema: "public",
                table: "Requests",
                column: "ParentId",
                principalSchema: "public",
                principalTable: "Requests",
                principalColumn: "RequestId",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Requests_Requests_ParentId",
                schema: "public",
                table: "Requests");

            migrationBuilder.DropIndex(
                name: "IX_Requests_ParentId",
                schema: "public",
                table: "Requests");

            migrationBuilder.DropColumn(
                name: "ClosedByActAt",
                schema: "public",
                table: "Requests");

            migrationBuilder.DropColumn(
                name: "FinishedAt",
                schema: "public",
                table: "Requests");

            migrationBuilder.DropColumn(
                name: "Garant",
                schema: "public",
                table: "Requests");

            migrationBuilder.DropColumn(
                name: "ParentId",
                schema: "public",
                table: "Requests");
        }
    }
}
