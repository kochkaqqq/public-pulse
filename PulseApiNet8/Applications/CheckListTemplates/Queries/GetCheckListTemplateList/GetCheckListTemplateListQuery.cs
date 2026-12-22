using Domain;
using MediatR;

namespace Application.CheckListTemplates.Queries.GetCheckListTemplateList
{
    public class GetCheckListTemplateListQuery : IRequest<List<CheckListTemplate>>
    {
    }
}