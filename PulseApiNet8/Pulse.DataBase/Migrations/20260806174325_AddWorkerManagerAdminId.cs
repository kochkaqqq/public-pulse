using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Pulse.DataBase.Migrations
{
    /// <inheritdoc />
    public partial class AddWorkerManagerAdminId : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "AdminId",
                schema: "public",
                table: "Workers",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "AdminId",
                schema: "public",
                table: "Managers",
                type: "integer",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Workers_AdminId",
                schema: "public",
                table: "Workers",
                column: "AdminId");

            migrationBuilder.CreateIndex(
                name: "IX_Managers_AdminId",
                schema: "public",
                table: "Managers",
                column: "AdminId");

            migrationBuilder.AddForeignKey(
                name: "FK_Managers_Admins_AdminId",
                schema: "public",
                table: "Managers",
                column: "AdminId",
                principalSchema: "public",
                principalTable: "Admins",
                principalColumn: "AdminId",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddForeignKey(
                name: "FK_Workers_Admins_AdminId",
                schema: "public",
                table: "Workers",
                column: "AdminId",
                principalSchema: "public",
                principalTable: "Admins",
                principalColumn: "AdminId",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Managers_Admins_AdminId",
                schema: "public",
                table: "Managers");

            migrationBuilder.DropForeignKey(
                name: "FK_Workers_Admins_AdminId",
                schema: "public",
                table: "Workers");

            migrationBuilder.DropIndex(
                name: "IX_Workers_AdminId",
                schema: "public",
                table: "Workers");

            migrationBuilder.DropIndex(
                name: "IX_Managers_AdminId",
                schema: "public",
                table: "Managers");

            migrationBuilder.DropColumn(
                name: "AdminId",
                schema: "public",
                table: "Workers");

            migrationBuilder.DropColumn(
                name: "AdminId",
                schema: "public",
                table: "Managers");
        }
    }
}
