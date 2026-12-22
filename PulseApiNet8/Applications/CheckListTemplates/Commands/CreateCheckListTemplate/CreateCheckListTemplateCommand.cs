using Domain;
using Domain.enums;
using MediatR;

namespace Application.CheckListTemplates.Commands.CreateCheckListTemplate
{
    public class CreateCheckListTemplateCommand : IRequest<CheckListTemplate>
    {
        public string Name { get; set; } = string.Empty;
        public List<CheckListTemplateItemDto> Items { get; set; } = new();
    }

    public class CheckListTemplateItemDto
    {
        public string Name { get; set; } = string.Empty;
        public CheckListValueType ValueType { get; set; }
    }
}