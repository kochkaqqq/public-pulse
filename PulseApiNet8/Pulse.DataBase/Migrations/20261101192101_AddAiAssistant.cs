using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Pulse.DataBase.Migrations
{
    /// <inheritdoc />
    public partial class AddAiAssistant : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
        CREATE OR REPLACE FUNCTION public.pulse_ai_normalize(document text) RETURNS text
        LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$ SELECT lower(translate(coalesce(document,''), 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ', 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя')) $$;
        CREATE OR REPLACE FUNCTION public.pulse_ai_query(query text) RETURNS tsquery
        LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$ SELECT plainto_tsquery('russian', public.pulse_ai_normalize(query)) || plainto_tsquery('russian', replace(public.pulse_ai_normalize(query), 'замена', 'заменены')) $$;
        CREATE OR REPLACE FUNCTION public.pulse_ai_vector(document text) RETURNS tsvector
        LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$ SELECT to_tsvector('russian', public.pulse_ai_normalize(document)) $$;
        CREATE OR REPLACE FUNCTION public.pulse_ai_matches(document text, query text) RETURNS boolean
        LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$ SELECT public.pulse_ai_vector(document) @@ public.pulse_ai_query(query) $$;
        CREATE OR REPLACE FUNCTION public.pulse_ai_rank(document text, query text) RETURNS real
        LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$ SELECT ts_rank(public.pulse_ai_vector(document), public.pulse_ai_query(query)) $$;
        """);
            migrationBuilder.Sql("""
        CREATE INDEX "IX_Clients_AiText" ON "Clients" USING gin (public.pulse_ai_vector("Name" || ' ' || "Address" || ' ' || coalesce("AdditionalInfo",'')));
        CREATE INDEX "IX_Requests_AiText" ON "Requests" USING gin (public.pulse_ai_vector("ReasonRequest" || ' ' || "NecessaryFunds" || ' ' || "InternalInfo"));
        CREATE INDEX "IX_Experiences_AiText" ON "Experiences" USING gin (public.pulse_ai_vector("DoneWork" || ' ' || "UsedMaterials" || ' ' || "WorkPlan" || ' ' || "RemainWork"));
        CREATE INDEX "IX_Reports_AiText" ON "Reports" USING gin (public.pulse_ai_vector("DoneWork" || ' ' || "UsedMaterials" || ' ' || "RemainWork" || ' ' || coalesce("ManagerComment",'')));
        """);
            migrationBuilder.DropIndex(
                name: "IX_Chats_OwnerAdminId",
                schema: "public",
                table: "Chats");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Chat_Context",
                schema: "public",
                table: "Chats");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Chat_Kind",
                schema: "public",
                table: "Chats");

            migrationBuilder.AlterColumn<int>(
                name: "AuthorAdminId",
                schema: "public",
                table: "ChatMessages",
                type: "integer",
                nullable: true,
                oldClrType: typeof(int),
                oldType: "integer");

            migrationBuilder.AddColumn<Guid>(
                name: "AssistantRunId",
                schema: "public",
                table: "ChatMessages",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "AuthorKind",
                schema: "public",
                table: "ChatMessages",
                type: "character varying(16)",
                maxLength: 16,
                nullable: false,
                defaultValue: "user");

            migrationBuilder.AddColumn<string>(
                name: "ReferencesJson",
                schema: "public",
                table: "ChatMessages",
                type: "jsonb",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "AssistantRuns",
                schema: "public",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ChatId = table.Column<Guid>(type: "uuid", nullable: false),
                    QuestionMessageId = table.Column<Guid>(type: "uuid", nullable: false),
                    AnswerMessageId = table.Column<Guid>(type: "uuid", nullable: true),
                    Status = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    Attempts = table.Column<int>(type: "integer", nullable: false),
                    LeaseToken = table.Column<Guid>(type: "uuid", nullable: true),
                    LeaseExpiresAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    AvailableAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    FinishedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    ErrorCode = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: true),
                    InputTokens = table.Column<long>(type: "bigint", nullable: false),
                    OutputTokens = table.Column<long>(type: "bigint", nullable: false),
                    ModelCalls = table.Column<int>(type: "integer", nullable: false),
                    ToolCalls = table.Column<int>(type: "integer", nullable: false),
                    DurationMilliseconds = table.Column<long>(type: "bigint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AssistantRuns", x => x.Id);
                    table.CheckConstraint("CK_AssistantRun_Status", "\"Status\" IN ('queued','running','completed','failed','cancelled')");
                    table.ForeignKey(
                        name: "FK_AssistantRuns_ChatMessages_ChatId_AnswerMessageId",
                        columns: x => new { x.ChatId, x.AnswerMessageId },
                        principalSchema: "public",
                        principalTable: "ChatMessages",
                        principalColumns: new[] { "ChatId", "Id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_AssistantRuns_ChatMessages_ChatId_QuestionMessageId",
                        columns: x => new { x.ChatId, x.QuestionMessageId },
                        principalSchema: "public",
                        principalTable: "ChatMessages",
                        principalColumns: new[] { "ChatId", "Id" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_AssistantRuns_Chats_ChatId",
                        column: x => x.ChatId,
                        principalSchema: "public",
                        principalTable: "Chats",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Chats_OwnerAdminId",
                schema: "public",
                table: "Chats",
                column: "OwnerAdminId",
                unique: true,
                filter: "\"Kind\" = 'assistant'");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Chat_Context",
                schema: "public",
                table: "Chats",
                sql: "(\"Kind\" = 'direct' AND \"DirectAdminLowId\" IS NOT NULL AND \"DirectAdminHighId\" IS NOT NULL AND \"DirectAdminHighId\" > \"DirectAdminLowId\" AND \"OwnerAdminId\" IS NULL AND \"OriginEntityId\" IS NULL AND \"ManagerTaskId\" IS NULL AND \"ExperienceId\" IS NULL)\r\nOR (\"Kind\" = 'group' AND \"DirectAdminLowId\" IS NULL AND \"DirectAdminHighId\" IS NULL AND \"OriginEntityId\" IS NULL AND \"ManagerTaskId\" IS NULL AND \"ExperienceId\" IS NULL)\r\nOR (\"Kind\" = 'assistant' AND \"OwnerAdminId\" IS NOT NULL AND \"DirectAdminLowId\" IS NULL AND \"DirectAdminHighId\" IS NULL AND \"OriginEntityId\" IS NULL AND \"ManagerTaskId\" IS NULL AND \"ExperienceId\" IS NULL)\r\nOR (\"Kind\" = 'general' AND \"OwnerAdminId\" IS NULL AND \"DirectAdminLowId\" IS NULL AND \"DirectAdminHighId\" IS NULL AND \"OriginEntityId\" IS NULL AND \"ManagerTaskId\" IS NULL AND \"ExperienceId\" IS NULL)\r\nOR (\"Kind\" = 'managerTask' AND \"ManagerTaskId\" = \"OriginEntityId\" AND \"ManagerTaskId\" IS NOT NULL AND \"ExperienceId\" IS NULL AND \"OwnerAdminId\" IS NULL AND \"DirectAdminLowId\" IS NULL AND \"DirectAdminHighId\" IS NULL)\r\nOR (\"Kind\" = 'experience' AND \"OriginEntityId\" IS NOT NULL AND \"ManagerTaskId\" IS NULL AND \"OwnerAdminId\" IS NULL AND \"DirectAdminLowId\" IS NULL AND \"DirectAdminHighId\" IS NULL AND ((\"ExperienceId\" = \"OriginEntityId\" AND \"ExperienceId\" IS NOT NULL AND \"ContextDeletedAt\" IS NULL) OR (\"ExperienceId\" IS NULL AND \"ContextDeletedAt\" IS NOT NULL)))");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Chat_Kind",
                schema: "public",
                table: "Chats",
                sql: "\"Kind\" IN ('direct','group','general','managerTask','experience','assistant')");

            migrationBuilder.CreateIndex(
                name: "IX_ChatMessages_AssistantRunId",
                schema: "public",
                table: "ChatMessages",
                column: "AssistantRunId",
                unique: true,
                filter: "\"AuthorKind\" = 'assistant'");

            migrationBuilder.AddCheckConstraint(
                name: "CK_ChatMessage_Author",
                schema: "public",
                table: "ChatMessages",
                sql: "(\"AuthorKind\" = 'user' AND \"AuthorAdminId\" IS NOT NULL) OR (\"AuthorKind\" = 'assistant' AND \"AuthorAdminId\" IS NULL AND \"AssistantRunId\" IS NOT NULL)");

            migrationBuilder.CreateIndex(
                name: "IX_AssistantRuns_AnswerMessageId",
                schema: "public",
                table: "AssistantRuns",
                column: "AnswerMessageId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_AssistantRuns_ChatId",
                schema: "public",
                table: "AssistantRuns",
                column: "ChatId",
                unique: true,
                filter: "\"Status\" IN ('queued','running')");

            migrationBuilder.CreateIndex(
                name: "IX_AssistantRuns_ChatId_AnswerMessageId",
                schema: "public",
                table: "AssistantRuns",
                columns: new[] { "ChatId", "AnswerMessageId" });

            migrationBuilder.CreateIndex(
                name: "IX_AssistantRuns_ChatId_QuestionMessageId",
                schema: "public",
                table: "AssistantRuns",
                columns: new[] { "ChatId", "QuestionMessageId" });

            migrationBuilder.CreateIndex(
                name: "IX_AssistantRuns_QuestionMessageId",
                schema: "public",
                table: "AssistantRuns",
                column: "QuestionMessageId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_AssistantRuns_Status_AvailableAt_CreatedAt",
                schema: "public",
                table: "AssistantRuns",
                columns: new[] { "Status", "AvailableAt", "CreatedAt" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Never silently discard assistant conversations during a rollback.
            migrationBuilder.Sql("DO $$ BEGIN IF EXISTS (SELECT 1 FROM \"Chats\" WHERE \"Kind\" = 'assistant') THEN RAISE EXCEPTION 'Export and explicitly remove assistant conversations before downgrading'; END IF; END $$;");
            migrationBuilder.Sql("DROP INDEX IF EXISTS \"IX_Clients_AiText\"; DROP INDEX IF EXISTS \"IX_Requests_AiText\"; DROP INDEX IF EXISTS \"IX_Experiences_AiText\"; DROP INDEX IF EXISTS \"IX_Reports_AiText\";");
            migrationBuilder.Sql("DROP FUNCTION IF EXISTS pulse_ai_matches(text,text); DROP FUNCTION IF EXISTS pulse_ai_rank(text,text); DROP FUNCTION IF EXISTS pulse_ai_vector(text); DROP FUNCTION IF EXISTS pulse_ai_query(text); DROP FUNCTION IF EXISTS pulse_ai_normalize(text);");
            migrationBuilder.DropTable(
                name: "AssistantRuns",
                schema: "public");

            migrationBuilder.DropIndex(
                name: "IX_Chats_OwnerAdminId",
                schema: "public",
                table: "Chats");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Chat_Context",
                schema: "public",
                table: "Chats");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Chat_Kind",
                schema: "public",
                table: "Chats");

            migrationBuilder.DropIndex(
                name: "IX_ChatMessages_AssistantRunId",
                schema: "public",
                table: "ChatMessages");

            migrationBuilder.DropCheckConstraint(
                name: "CK_ChatMessage_Author",
                schema: "public",
                table: "ChatMessages");

            migrationBuilder.DropColumn(
                name: "AssistantRunId",
                schema: "public",
                table: "ChatMessages");

            migrationBuilder.DropColumn(
                name: "AuthorKind",
                schema: "public",
                table: "ChatMessages");

            migrationBuilder.DropColumn(
                name: "ReferencesJson",
                schema: "public",
                table: "ChatMessages");

            migrationBuilder.AlterColumn<int>(
                name: "AuthorAdminId",
                schema: "public",
                table: "ChatMessages",
                type: "integer",
                nullable: false,
                defaultValue: 0,
                oldClrType: typeof(int),
                oldType: "integer",
                oldNullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Chats_OwnerAdminId",
                schema: "public",
                table: "Chats",
                column: "OwnerAdminId");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Chat_Context",
                schema: "public",
                table: "Chats",
                sql: "(\"Kind\" = 'direct' AND \"DirectAdminLowId\" IS NOT NULL AND \"DirectAdminHighId\" IS NOT NULL AND \"DirectAdminHighId\" > \"DirectAdminLowId\" AND \"OwnerAdminId\" IS NULL AND \"OriginEntityId\" IS NULL AND \"ManagerTaskId\" IS NULL AND \"ExperienceId\" IS NULL)\nOR (\"Kind\" = 'group' AND \"DirectAdminLowId\" IS NULL AND \"DirectAdminHighId\" IS NULL AND \"OriginEntityId\" IS NULL AND \"ManagerTaskId\" IS NULL AND \"ExperienceId\" IS NULL)\nOR (\"Kind\" = 'general' AND \"OwnerAdminId\" IS NULL AND \"DirectAdminLowId\" IS NULL AND \"DirectAdminHighId\" IS NULL AND \"OriginEntityId\" IS NULL AND \"ManagerTaskId\" IS NULL AND \"ExperienceId\" IS NULL)\nOR (\"Kind\" = 'managerTask' AND \"ManagerTaskId\" = \"OriginEntityId\" AND \"ManagerTaskId\" IS NOT NULL AND \"ExperienceId\" IS NULL AND \"OwnerAdminId\" IS NULL AND \"DirectAdminLowId\" IS NULL AND \"DirectAdminHighId\" IS NULL)\nOR (\"Kind\" = 'experience' AND \"OriginEntityId\" IS NOT NULL AND \"ManagerTaskId\" IS NULL AND \"OwnerAdminId\" IS NULL AND \"DirectAdminLowId\" IS NULL AND \"DirectAdminHighId\" IS NULL AND ((\"ExperienceId\" = \"OriginEntityId\" AND \"ExperienceId\" IS NOT NULL AND \"ContextDeletedAt\" IS NULL) OR (\"ExperienceId\" IS NULL AND \"ContextDeletedAt\" IS NOT NULL)))");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Chat_Kind",
                schema: "public",
                table: "Chats",
                sql: "\"Kind\" IN ('direct','group','general','managerTask','experience')");
        }
    }
}
