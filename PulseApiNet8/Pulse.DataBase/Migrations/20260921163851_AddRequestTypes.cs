using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Pulse.DataBase.Migrations
{
    /// <inheritdoc />
    public partial class AddRequestTypes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Garant",
                schema: "public",
                table: "Requests");

            migrationBuilder.AddColumn<int>(
                name: "RequestType",
                schema: "public",
                table: "Requests",
                type: "integer",
                nullable: false,
                defaultValue: 0);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "RequestType",
                schema: "public",
                table: "Requests");

            migrationBuilder.AddColumn<bool>(
                name: "Garant",
                schema: "public",
                table: "Requests",
                type: "boolean",
                nullable: false,
                defaultValue: false);
        }
    }
}
