using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Pulse.DataBase.Migrations
{
    /// <inheritdoc />
    public partial class AddRequestAttachments : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "RequestAttachment",
                schema: "public",
                columns: table => new
                {
                    AttachmentsDocumentId = table.Column<int>(type: "integer", nullable: false),
                    RequestId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RequestAttachment", x => new { x.AttachmentsDocumentId, x.RequestId });
                    table.ForeignKey(
                        name: "FK_RequestAttachment_Documents_AttachmentsDocumentId",
                        column: x => x.AttachmentsDocumentId,
                        principalSchema: "public",
                        principalTable: "Documents",
                        principalColumn: "DocumentId",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_RequestAttachment_Requests_RequestId",
                        column: x => x.RequestId,
                        principalSchema: "public",
                        principalTable: "Requests",
                        principalColumn: "RequestId",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_RequestAttachment_RequestId",
                schema: "public",
                table: "RequestAttachment",
                column: "RequestId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "RequestAttachment",
                schema: "public");
        }
    }
}
