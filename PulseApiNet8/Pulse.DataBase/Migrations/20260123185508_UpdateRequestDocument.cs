using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Pulse.DataBase.Migrations
{
    /// <inheritdoc />
    public partial class UpdateRequestDocument : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "File",
                schema: "public",
                table: "Documents");

            migrationBuilder.RenameColumn(
                name: "Hash",
                schema: "public",
                table: "Documents",
                newName: "FileLink");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.RenameColumn(
                name: "FileLink",
                schema: "public",
                table: "Documents",
                newName: "Hash");

            migrationBuilder.AddColumn<byte[]>(
                name: "File",
                schema: "public",
                table: "Documents",
                type: "bytea",
                nullable: false,
                defaultValue: new byte[0]);
        }
    }
}
