using Application.WorkerDowntimes.DTO;
using MediatR;

namespace Application.WorkerDowntimes.Commands.EndWorkerDowntime
{
    public class EndWorkerDowntimeCommand : IRequest<WorkerDowntimeDTO?>
    {
        public int ExperienceId { get; set; }
        public int WorkerId { get; set; }
        public int? DowntimeId { get; set; }
        [System.Text.Json.Serialization.JsonConverter(typeof(LocalDateTimeConverter))]
        public DateTime? TimeEnd { get; set; }
    }
}
