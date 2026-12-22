using MediatR;
using System.Collections.Generic;

namespace Application.ManagerTasks.Queries.GetMyManagerTasks
{
    public class GetMyManagerTasksQuery : IRequest<List<ManagerTaskDTO>>
    {
        public int AdminId { get; set; }
    }
}
