using Domain;
using Domain.enums;
using MediatR;

namespace Application.CheckListTemplates.Commands.UpdateCheckListTemplate
{
    public class UpdateCheckListTemplateCommand : IRequest<CheckListTemplate>
    {
        public int Id { get; set; }
        public string? Name { get; set; }
        public List<CheckListTemplateItemDto>? Items { get; set; }
    }

    public class CheckListTemplateItemDto
    {
        public string Name { get; set; } = string.Empty;
        public CheckListValueType ValueType { get; set; }
    }
}