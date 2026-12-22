using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Pulse.DataBase.Migrations
{
    /// <inheritdoc />
    public partial class RemoveMainWorkerId : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Experiences_Workers_MainWorkerId",
                schema: "public",
                table: "Experiences");

            migrationBuilder.DropIndex(
                name: "IX_Experiences_MainWorkerId",
                schema: "public",
                table: "Experiences");

            migrationBuilder.DropColumn(
                name: "MainWorkerId",
                schema: "public",
                table: "Experiences");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "MainWorkerId",
                schema: "public",
                table: "Experiences",
                type: "integer",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Experiences_MainWorkerId",
                schema: "public",
                table: "Experiences",
                column: "MainWorkerId");

            migrationBuilder.AddForeignKey(
                name: "FK_Experiences_Workers_MainWorkerId",
                schema: "public",
                table: "Experiences",
                column: "MainWorkerId",
                principalSchema: "public",
                principalTable: "Workers",
                principalColumn: "WorkerId",
                onDelete: ReferentialAction.SetNull);
        }
    }
}
