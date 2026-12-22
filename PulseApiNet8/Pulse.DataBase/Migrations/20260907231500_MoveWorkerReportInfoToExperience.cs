using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Pulse.DataBase.Migrations
{
    /// <inheritdoc />
    public partial class MoveWorkerReportInfoToExperience : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // 1. Добавляем колонку ExperienceId
            migrationBuilder.AddColumn<int>(
                name: "ExperienceId",
                schema: "public",
                table: "WorkerReportInfo",
                type: "integer",
                nullable: true);

            // 2. Переносим данные из связанной таблицы Reports
            migrationBuilder.Sql(@"
                UPDATE ""WorkerReportInfo"" wri
                SET ""ExperienceId"" = r.""ExperienceId""
                FROM ""Reports"" r
                WHERE wri.""ReportId"" = r.""ReportId"";
            ");

            // 3. Удаляем записи без привязки к выезду, если такие были
            migrationBuilder.Sql(@"
                DELETE FROM ""WorkerReportInfo"" WHERE ""ExperienceId"" IS NULL;
            ");

            // 4. Удаляем старый первичный ключ и внешний ключ на Reports
            migrationBuilder.DropPrimaryKey(
                name: "PK_WorkerReportInfo",
                schema: "public",
                table: "WorkerReportInfo");

            migrationBuilder.DropForeignKey(
                name: "FK_WorkerReportInfo_Reports_ReportId",
                schema: "public",
                table: "WorkerReportInfo");

            // 5. Делаем ExperienceId обязательным
            migrationBuilder.AlterColumn<int>(
                name: "ExperienceId",
                schema: "public",
                table: "WorkerReportInfo",
                type: "integer",
                nullable: false,
                defaultValue: 0,
                oldClrType: typeof(int),
                oldType: "integer",
                oldNullable: true);

            // 6. Удаляем колонку ReportId
            migrationBuilder.DropColumn(
                name: "ReportId",
                schema: "public",
                table: "WorkerReportInfo");

            // 7. Создаем новый первичный ключ на (ExperienceId, WorkerId)
            migrationBuilder.AddPrimaryKey(
                name: "PK_WorkerReportInfo",
                schema: "public",
                table: "WorkerReportInfo",
                columns: new[] { "ExperienceId", "WorkerId" });

            // 8. Создаем новый внешний ключ на Experiences
            migrationBuilder.AddForeignKey(
                name: "FK_WorkerReportInfo_Experiences_ExperienceId",
                schema: "public",
                table: "WorkerReportInfo",
                column: "ExperienceId",
                principalSchema: "public",
                principalTable: "Experiences",
                principalColumn: "ExperienceId",
                onDelete: ReferentialAction.Cascade);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // 1. Добавляем колонку ReportId
            migrationBuilder.AddColumn<int>(
                name: "ReportId",
                schema: "public",
                table: "WorkerReportInfo",
                type: "integer",
                nullable: true);

            // 2. Восстанавливаем ReportId из Reports
            migrationBuilder.Sql(@"
                UPDATE ""WorkerReportInfo"" wri
                SET ""ReportId"" = r.""ReportId""
                FROM ""Reports"" r
                WHERE wri.""ExperienceId"" = r.""ExperienceId"";
            ");

            // 3. Удаляем записи без привязки к отчету
            migrationBuilder.Sql(@"
                DELETE FROM ""WorkerReportInfo"" WHERE ""ReportId"" IS NULL;
            ");

            // 4. Удаляем новый первичный ключ и внешний ключ
            migrationBuilder.DropPrimaryKey(
                name: "PK_WorkerReportInfo",
                schema: "public",
                table: "WorkerReportInfo");

            migrationBuilder.DropForeignKey(
                name: "FK_WorkerReportInfo_Experiences_ExperienceId",
                schema: "public",
                table: "WorkerReportInfo");

            // 5. Делаем ReportId NOT NULL
            migrationBuilder.AlterColumn<int>(
                name: "ReportId",
                schema: "public",
                table: "WorkerReportInfo",
                type: "integer",
                nullable: false,
                defaultValue: 0,
                oldClrType: typeof(int),
                oldType: "integer",
                oldNullable: true);

            // 6. Удаляем колонку ExperienceId
            migrationBuilder.DropColumn(
                name: "ExperienceId",
                schema: "public",
                table: "WorkerReportInfo");

            // 7. Восстанавливаем старый PK и FK
            migrationBuilder.AddPrimaryKey(
                name: "PK_WorkerReportInfo",
                schema: "public",
                table: "WorkerReportInfo",
                columns: new[] { "ReportId", "WorkerId" });

            migrationBuilder.AddForeignKey(
                name: "FK_WorkerReportInfo_Reports_ReportId",
                schema: "public",
                table: "WorkerReportInfo",
                column: "ReportId",
                principalSchema: "public",
                principalTable: "Reports",
                principalColumn: "ReportId",
                onDelete: ReferentialAction.Cascade);
        }
    }
}
