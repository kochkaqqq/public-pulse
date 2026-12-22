using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Pulse.DataBase.Migrations
{
    /// <inheritdoc />
    public partial class CheckListUpdate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            

            migrationBuilder.AddColumn<string>(
                name: "EquipmentValues",
                schema: "public",
                table: "ExperienceCheckListItem",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "Notes",
                schema: "public",
                table: "ExperienceCheckListItem",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "EquipmentNames",
                schema: "public",
                table: "ExperienceCheckList",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<int>(
                name: "EquipmentWorkedCount",
                schema: "public",
                table: "ExperienceCheckList",
                type: "integer",
                nullable: false,
                defaultValue: 0);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {

            migrationBuilder.DropColumn(
                name: "EquipmentValues",
                schema: "public",
                table: "ExperienceCheckListItem");

            migrationBuilder.DropColumn(
                name: "Notes",
                schema: "public",
                table: "ExperienceCheckListItem");

            migrationBuilder.DropColumn(
                name: "EquipmentNames",
                schema: "public",
                table: "ExperienceCheckList");

            migrationBuilder.DropColumn(
                name: "EquipmentWorkedCount",
                schema: "public",
                table: "ExperienceCheckList");
        }
    }
}
