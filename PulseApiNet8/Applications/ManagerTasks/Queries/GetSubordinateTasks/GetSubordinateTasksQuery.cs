using Application.ManagerTasks.Queries.GetMyManagerTasks;
using MediatR;
using System;
using System.Collections.Generic;

namespace Application.ManagerTasks.Queries.GetSubordinateTasks
{
    public class GetSubordinateTasksQuery : IRequest<List<ManagerTaskDTO>>
    {
        public int? AssigneeManagerId { get; set; }
        public bool? IsCompleted { get; set; }
        public DateTime? FromDate { get; set; }
        public DateTime? ToDate { get; set; }
    }
}
