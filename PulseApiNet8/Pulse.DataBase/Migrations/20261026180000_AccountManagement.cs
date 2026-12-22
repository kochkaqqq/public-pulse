using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Pulse.DataBase.Migrations;

using Office.DataBase;

[DbContext(typeof(ApplicationContext))]
[Migration("20261026180000_AccountManagement")]
public partial class AccountManagement : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        // Refuse ambiguous legacy links rather than guessing which person owns a login.
        migrationBuilder.Sql("""
            DO $$ BEGIN
                IF EXISTS (
                    SELECT "AdminId" FROM (
                        SELECT "AdminId" FROM public."Workers" WHERE "AdminId" IS NOT NULL
                        UNION ALL
                        SELECT "AdminId" FROM public."Managers" WHERE "AdminId" IS NOT NULL
                    ) links GROUP BY "AdminId" HAVING COUNT(*) > 1
                ) THEN
                    RAISE EXCEPTION 'AccountManagement: an AdminId is linked to multiple profiles. Resolve links before migrating.';
                END IF;
            END $$;
            """);
        migrationBuilder.AddColumn<int>(name: "SessionVersion", schema: "public", table: "Admins", nullable: false, defaultValue: 0);
        // The current downtime model already supports long text. Its previous
        // migration snapshot still described varchar columns; align the database
        // without reintroducing limits into the existing feature.
        migrationBuilder.AlterColumn<string>(name: "Reason", schema: "public", table: "WorkerDowntime",
            type: "text", nullable: false, oldClrType: typeof(string), oldType: "character varying(200)", oldMaxLength: 200);
        migrationBuilder.AlterColumn<string>(name: "Comment", schema: "public", table: "WorkerDowntime",
            type: "text", nullable: true, oldClrType: typeof(string), oldType: "character varying(1000)", oldMaxLength: 1000, oldNullable: true);
        foreach (var table in new[] { "Workers", "Managers" })
        {
            migrationBuilder.DropIndex(name: $"IX_{table}_Name", schema: "public", table: table);
            migrationBuilder.CreateIndex(name: $"IX_{table}_Name", schema: "public", table: table, column: "Name");
            migrationBuilder.DropIndex(name: $"IX_{table}_AdminId", schema: "public", table: table);
            migrationBuilder.CreateIndex(name: $"IX_{table}_AdminId", schema: "public", table: table,
                column: "AdminId", unique: true, filter: "\"AdminId\" IS NOT NULL");
        }
        // Lock the common identity row before checking the other profile table. This
        // serializes concurrent cross-table links as well as enforcing uniqueness.
        migrationBuilder.Sql("""
            CREATE FUNCTION public.enforce_account_profile_link() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                IF NEW."AdminId" IS NULL THEN RETURN NEW; END IF;
                PERFORM 1 FROM public."Admins" WHERE "AdminId" = NEW."AdminId" FOR UPDATE;
                IF (TG_TABLE_NAME = 'Workers' AND EXISTS (SELECT 1 FROM public."Managers" WHERE "AdminId" = NEW."AdminId"))
                   OR (TG_TABLE_NAME = 'Managers' AND EXISTS (SELECT 1 FROM public."Workers" WHERE "AdminId" = NEW."AdminId")) THEN
                    RAISE EXCEPTION 'Account already linked to another profile' USING ERRCODE = '23505';
                END IF;
                RETURN NEW;
            END $$;
            CREATE TRIGGER worker_account_link BEFORE INSERT OR UPDATE OF "AdminId" ON public."Workers"
                FOR EACH ROW EXECUTE FUNCTION public.enforce_account_profile_link();
            CREATE TRIGGER manager_account_link BEFORE INSERT OR UPDATE OF "AdminId" ON public."Managers"
                FOR EACH ROW EXECUTE FUNCTION public.enforce_account_profile_link();
            UPDATE public."Admins" SET "IsActive" = FALSE, "SessionVersion" = "SessionVersion" + 1
                WHERE "AdminId" IN (
                    SELECT "AdminId" FROM public."Workers" WHERE "IsArchive" AND "AdminId" IS NOT NULL
                    UNION SELECT "AdminId" FROM public."Managers" WHERE "IsArchive" AND "AdminId" IS NOT NULL
                );
            UPDATE public."RefreshTokens" SET "IsRevoked" = TRUE, "RevokedAt" = NOW()
                WHERE NOT "IsRevoked" AND "AdminId" IN (SELECT "AdminId" FROM public."Admins" WHERE NOT "IsActive");
            """);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            DROP TRIGGER worker_account_link ON public."Workers";
            DROP TRIGGER manager_account_link ON public."Managers";
            DROP FUNCTION public.enforce_account_profile_link();
            """);
        foreach (var table in new[] { "Workers", "Managers" })
        {
            migrationBuilder.DropIndex(name: $"IX_{table}_Name", schema: "public", table: table);
            migrationBuilder.CreateIndex(name: $"IX_{table}_Name", schema: "public", table: table, column: "Name", unique: true);
            migrationBuilder.DropIndex(name: $"IX_{table}_AdminId", schema: "public", table: table);
            migrationBuilder.CreateIndex(name: $"IX_{table}_AdminId", schema: "public", table: table, column: "AdminId");
        }
        migrationBuilder.DropColumn(name: "SessionVersion", schema: "public", table: "Admins");
        migrationBuilder.AlterColumn<string>(name: "Reason", schema: "public", table: "WorkerDowntime",
            type: "character varying(200)", maxLength: 200, nullable: false, oldClrType: typeof(string), oldType: "text");
        migrationBuilder.AlterColumn<string>(name: "Comment", schema: "public", table: "WorkerDowntime",
            type: "character varying(1000)", maxLength: 1000, nullable: true, oldClrType: typeof(string), oldType: "text", oldNullable: true);
    }
}
