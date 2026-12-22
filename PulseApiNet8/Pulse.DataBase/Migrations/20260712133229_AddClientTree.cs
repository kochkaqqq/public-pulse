using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Pulse.DataBase.Migrations
{
    /// <inheritdoc />
    public partial class AddClientTree : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "ParentId",
                schema: "public",
                table: "Clients",
                type: "integer",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Clients_ParentId",
                schema: "public",
                table: "Clients",
                column: "ParentId");

            migrationBuilder.AddForeignKey(
                name: "FK_Clients_Clients_ParentId",
                schema: "public",
                table: "Clients",
                column: "ParentId",
                principalSchema: "public",
                principalTable: "Clients",
                principalColumn: "ClientId",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Clients_Clients_ParentId",
                schema: "public",
                table: "Clients");

            migrationBuilder.DropIndex(
                name: "IX_Clients_ParentId",
                schema: "public",
                table: "Clients");

            migrationBuilder.DropColumn(
                name: "ParentId",
                schema: "public",
                table: "Clients");
        }
    }
}
