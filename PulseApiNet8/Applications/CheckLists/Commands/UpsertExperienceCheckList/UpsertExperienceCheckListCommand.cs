using Domain;
using Domain.enums;
using MediatR;

namespace Application.CheckLists.Commands.UpsertExperienceCheckList
{
    public class UpsertExperienceCheckListCommand : IRequest<ExperienceCheckList>
    {
        public int ExperienceId { get; set; }
        public int EquipmentWorkedCount { get; set; } = 0;
        public List<string> EquipmentNames { get; set; } = new();
        public bool IsWorker { get; set; } = false;
        public List<ExperienceCheckListItemDto> Items { get; set; } = new();
    }

    public class ExperienceCheckListItemDto
    {
        public int? Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public CheckListValueType ValueType { get; set; }
        public string? Value { get; set; }
        public string? Notes { get; set; }
        public List<string?> EquipmentValues { get; set; } = new();
    }
}