using Application.WorkerDowntimes.DTO;
using MediatR;

namespace Application.WorkerDowntimes.Commands.StartWorkerDowntime
{
    public class StartWorkerDowntimeCommand : IRequest<WorkerDowntimeDTO>
    {
        public int ExperienceId { get; set; }
        public int WorkerId { get; set; }
        [System.Text.Json.Serialization.JsonConverter(typeof(LocalDateTimeConverter))]
        public DateTime? TimeStart { get; set; }
        public string Reason { get; set; } = string.Empty;
        public string? Comment { get; set; }
    }
}
