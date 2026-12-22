using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Pulse.DataBase.Migrations
{
    /// <inheritdoc />
    public partial class AddUserChats : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "Chats",
                schema: "public",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Kind = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                    Title = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: true),
                    OwnerAdminId = table.Column<int>(type: "integer", nullable: true),
                    DirectAdminLowId = table.Column<int>(type: "integer", nullable: true),
                    DirectAdminHighId = table.Column<int>(type: "integer", nullable: true),
                    ManagerTaskId = table.Column<int>(type: "integer", nullable: true),
                    ExperienceId = table.Column<int>(type: "integer", nullable: true),
                    OriginEntityId = table.Column<int>(type: "integer", nullable: true),
                    ContextSnapshot = table.Column<string>(type: "jsonb", nullable: true),
                    ContextDeletedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    LastMessageAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    NextSequence = table.Column<long>(type: "bigint", nullable: false),
                    Revision = table.Column<long>(type: "bigint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Chats", x => x.Id);
                    table.CheckConstraint("CK_Chat_Context", "(\"Kind\" = 'direct' AND \"DirectAdminLowId\" IS NOT NULL AND \"DirectAdminHighId\" IS NOT NULL AND \"DirectAdminHighId\" > \"DirectAdminLowId\" AND \"OwnerAdminId\" IS NULL AND \"OriginEntityId\" IS NULL AND \"ManagerTaskId\" IS NULL AND \"ExperienceId\" IS NULL)\nOR (\"Kind\" = 'group' AND \"DirectAdminLowId\" IS NULL AND \"DirectAdminHighId\" IS NULL AND \"OriginEntityId\" IS NULL AND \"ManagerTaskId\" IS NULL AND \"ExperienceId\" IS NULL)\nOR (\"Kind\" = 'general' AND \"OwnerAdminId\" IS NULL AND \"DirectAdminLowId\" IS NULL AND \"DirectAdminHighId\" IS NULL AND \"OriginEntityId\" IS NULL AND \"ManagerTaskId\" IS NULL AND \"ExperienceId\" IS NULL)\nOR (\"Kind\" = 'managerTask' AND \"ManagerTaskId\" = \"OriginEntityId\" AND \"ManagerTaskId\" IS NOT NULL AND \"ExperienceId\" IS NULL AND \"OwnerAdminId\" IS NULL AND \"DirectAdminLowId\" IS NULL AND \"DirectAdminHighId\" IS NULL)\nOR (\"Kind\" = 'experience' AND \"OriginEntityId\" IS NOT NULL AND \"ManagerTaskId\" IS NULL AND \"OwnerAdminId\" IS NULL AND \"DirectAdminLowId\" IS NULL AND \"DirectAdminHighId\" IS NULL AND ((\"ExperienceId\" = \"OriginEntityId\" AND \"ExperienceId\" IS NOT NULL AND \"ContextDeletedAt\" IS NULL) OR (\"ExperienceId\" IS NULL AND \"ContextDeletedAt\" IS NOT NULL)))");
                    table.CheckConstraint("CK_Chat_Kind", "\"Kind\" IN ('direct','group','general','managerTask','experience')");
                    table.ForeignKey(
                        name: "FK_Chats_Admins_DirectAdminHighId",
                        column: x => x.DirectAdminHighId,
                        principalSchema: "public",
                        principalTable: "Admins",
                        principalColumn: "AdminId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Chats_Admins_DirectAdminLowId",
                        column: x => x.DirectAdminLowId,
                        principalSchema: "public",
                        principalTable: "Admins",
                        principalColumn: "AdminId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Chats_Admins_OwnerAdminId",
                        column: x => x.OwnerAdminId,
                        principalSchema: "public",
                        principalTable: "Admins",
                        principalColumn: "AdminId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Chats_Experiences_ExperienceId",
                        column: x => x.ExperienceId,
                        principalSchema: "public",
                        principalTable: "Experiences",
                        principalColumn: "ExperienceId",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_Chats_ManagerTasks_ManagerTaskId",
                        column: x => x.ManagerTaskId,
                        principalSchema: "public",
                        principalTable: "ManagerTasks",
                        principalColumn: "ManagerTaskId",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "NotificationDevices",
                schema: "public",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    AdminId = table.Column<int>(type: "integer", nullable: false),
                    InstallationId = table.Column<Guid>(type: "uuid", nullable: false),
                    Platform = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    Provider = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    Token = table.Column<string>(type: "character varying(4096)", maxLength: 4096, nullable: false),
                    TokenHash = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    IsEnabled = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_NotificationDevices", x => x.Id);
                    table.ForeignKey(
                        name: "FK_NotificationDevices_Admins_AdminId",
                        column: x => x.AdminId,
                        principalSchema: "public",
                        principalTable: "Admins",
                        principalColumn: "AdminId",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "ChatFrozenWorkerMembers",
                schema: "public",
                columns: table => new
                {
                    ChatId = table.Column<Guid>(type: "uuid", nullable: false),
                    AdminId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ChatFrozenWorkerMembers", x => new { x.ChatId, x.AdminId });
                    table.ForeignKey(
                        name: "FK_ChatFrozenWorkerMembers_Admins_AdminId",
                        column: x => x.AdminId,
                        principalSchema: "public",
                        principalTable: "Admins",
                        principalColumn: "AdminId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ChatFrozenWorkerMembers_Chats_ChatId",
                        column: x => x.ChatId,
                        principalSchema: "public",
                        principalTable: "Chats",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ChatMembers",
                schema: "public",
                columns: table => new
                {
                    ChatId = table.Column<Guid>(type: "uuid", nullable: false),
                    AdminId = table.Column<int>(type: "integer", nullable: false),
                    JoinedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    LeftAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    LastReadSequence = table.Column<long>(type: "bigint", nullable: false),
                    IsMuted = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ChatMembers", x => new { x.ChatId, x.AdminId });
                    table.ForeignKey(
                        name: "FK_ChatMembers_Admins_AdminId",
                        column: x => x.AdminId,
                        principalSchema: "public",
                        principalTable: "Admins",
                        principalColumn: "AdminId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ChatMembers_Chats_ChatId",
                        column: x => x.ChatId,
                        principalSchema: "public",
                        principalTable: "Chats",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ChatMessages",
                schema: "public",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ChatId = table.Column<Guid>(type: "uuid", nullable: false),
                    Sequence = table.Column<long>(type: "bigint", nullable: false),
                    AuthorAdminId = table.Column<int>(type: "integer", nullable: false),
                    ClientMessageId = table.Column<Guid>(type: "uuid", nullable: false),
                    RequestFingerprint = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Text = table.Column<string>(type: "character varying(16384)", maxLength: 16384, nullable: true),
                    ReplyToMessageId = table.Column<Guid>(type: "uuid", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    EditedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    DeletedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    Version = table.Column<long>(type: "bigint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ChatMessages", x => x.Id);
                    table.UniqueConstraint("AK_ChatMessages_ChatId_Id", x => new { x.ChatId, x.Id });
                    table.ForeignKey(
                        name: "FK_ChatMessages_Admins_AuthorAdminId",
                        column: x => x.AuthorAdminId,
                        principalSchema: "public",
                        principalTable: "Admins",
                        principalColumn: "AdminId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ChatMessages_ChatMessages_ChatId_ReplyToMessageId",
                        columns: x => new { x.ChatId, x.ReplyToMessageId },
                        principalSchema: "public",
                        principalTable: "ChatMessages",
                        principalColumns: new[] { "ChatId", "Id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ChatMessages_Chats_ChatId",
                        column: x => x.ChatId,
                        principalSchema: "public",
                        principalTable: "Chats",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ChatAttachments",
                schema: "public",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ChatId = table.Column<Guid>(type: "uuid", nullable: false),
                    UploadedByAdminId = table.Column<int>(type: "integer", nullable: false),
                    MessageId = table.Column<Guid>(type: "uuid", nullable: true),
                    StorageKey = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    OriginalFileName = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: false),
                    ContentType = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    Size = table.Column<long>(type: "bigint", nullable: false),
                    State = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    ExpiresAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    DeletedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ChatAttachments", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ChatAttachments_Admins_UploadedByAdminId",
                        column: x => x.UploadedByAdminId,
                        principalSchema: "public",
                        principalTable: "Admins",
                        principalColumn: "AdminId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ChatAttachments_ChatMessages_ChatId_MessageId",
                        columns: x => new { x.ChatId, x.MessageId },
                        principalSchema: "public",
                        principalTable: "ChatMessages",
                        principalColumns: new[] { "ChatId", "Id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ChatAttachments_Chats_ChatId",
                        column: x => x.ChatId,
                        principalSchema: "public",
                        principalTable: "Chats",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ChatAttachments_ChatId_MessageId",
                schema: "public",
                table: "ChatAttachments",
                columns: new[] { "ChatId", "MessageId" });

            migrationBuilder.CreateIndex(
                name: "IX_ChatAttachments_State_ExpiresAt",
                schema: "public",
                table: "ChatAttachments",
                columns: new[] { "State", "ExpiresAt" });

            migrationBuilder.CreateIndex(
                name: "IX_ChatAttachments_UploadedByAdminId",
                schema: "public",
                table: "ChatAttachments",
                column: "UploadedByAdminId");

            migrationBuilder.CreateIndex(
                name: "IX_ChatFrozenWorkerMembers_AdminId",
                schema: "public",
                table: "ChatFrozenWorkerMembers",
                column: "AdminId");

            migrationBuilder.CreateIndex(
                name: "IX_ChatMembers_AdminId_ChatId",
                schema: "public",
                table: "ChatMembers",
                columns: new[] { "AdminId", "ChatId" });

            migrationBuilder.CreateIndex(
                name: "IX_ChatMessages_AuthorAdminId_ClientMessageId",
                schema: "public",
                table: "ChatMessages",
                columns: new[] { "AuthorAdminId", "ClientMessageId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ChatMessages_ChatId_AuthorAdminId_Sequence",
                schema: "public",
                table: "ChatMessages",
                columns: new[] { "ChatId", "AuthorAdminId", "Sequence" });

            migrationBuilder.CreateIndex(
                name: "IX_ChatMessages_ChatId_ReplyToMessageId",
                schema: "public",
                table: "ChatMessages",
                columns: new[] { "ChatId", "ReplyToMessageId" });

            migrationBuilder.CreateIndex(
                name: "IX_ChatMessages_ChatId_Sequence",
                schema: "public",
                table: "ChatMessages",
                columns: new[] { "ChatId", "Sequence" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Chats_DirectAdminHighId",
                schema: "public",
                table: "Chats",
                column: "DirectAdminHighId");

            migrationBuilder.CreateIndex(
                name: "IX_Chats_DirectAdminLowId_DirectAdminHighId",
                schema: "public",
                table: "Chats",
                columns: new[] { "DirectAdminLowId", "DirectAdminHighId" },
                unique: true,
                filter: "\"Kind\" = 'direct'");

            migrationBuilder.CreateIndex(
                name: "IX_Chats_ExperienceId",
                schema: "public",
                table: "Chats",
                column: "ExperienceId");

            migrationBuilder.CreateIndex(
                name: "IX_Chats_Kind",
                schema: "public",
                table: "Chats",
                column: "Kind",
                unique: true,
                filter: "\"Kind\" = 'general'");

            migrationBuilder.CreateIndex(
                name: "IX_Chats_Kind_OriginEntityId",
                schema: "public",
                table: "Chats",
                columns: new[] { "Kind", "OriginEntityId" },
                unique: true,
                filter: "\"OriginEntityId\" IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_Chats_LastMessageAt_Id",
                schema: "public",
                table: "Chats",
                columns: new[] { "LastMessageAt", "Id" });

            migrationBuilder.CreateIndex(
                name: "IX_Chats_ManagerTaskId",
                schema: "public",
                table: "Chats",
                column: "ManagerTaskId");

            migrationBuilder.CreateIndex(
                name: "IX_Chats_OwnerAdminId",
                schema: "public",
                table: "Chats",
                column: "OwnerAdminId");

            migrationBuilder.CreateIndex(
                name: "IX_NotificationDevices_AdminId",
                schema: "public",
                table: "NotificationDevices",
                column: "AdminId");

            migrationBuilder.CreateIndex(
                name: "IX_NotificationDevices_InstallationId",
                schema: "public",
                table: "NotificationDevices",
                column: "InstallationId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_NotificationDevices_TokenHash",
                schema: "public",
                table: "NotificationDevices",
                column: "TokenHash",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ChatAttachments",
                schema: "public");

            migrationBuilder.DropTable(
                name: "ChatFrozenWorkerMembers",
                schema: "public");

            migrationBuilder.DropTable(
                name: "ChatMembers",
                schema: "public");

            migrationBuilder.DropTable(
                name: "NotificationDevices",
                schema: "public");

            migrationBuilder.DropTable(
                name: "ChatMessages",
                schema: "public");

            migrationBuilder.DropTable(
                name: "Chats",
                schema: "public");
        }
    }
}
