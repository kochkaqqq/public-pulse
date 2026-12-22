using Domain;
using MediatR;

namespace Application.CheckListTemplates.Queries.GetCheckListTemplate
{
    public class GetCheckListTemplateQuery : IRequest<CheckListTemplate>
    {
        public int Id { get; set; }
    }
}