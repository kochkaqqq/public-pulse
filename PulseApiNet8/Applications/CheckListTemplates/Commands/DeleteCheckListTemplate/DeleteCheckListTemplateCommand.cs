using MediatR;

namespace Application.CheckListTemplates.Commands.DeleteCheckListTemplate
{
    public class DeleteCheckListTemplateCommand : IRequest<Unit>
    {
        public int Id { get; set; }
    }
}