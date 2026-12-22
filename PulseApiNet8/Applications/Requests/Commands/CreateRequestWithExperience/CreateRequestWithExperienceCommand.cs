using Domain;
using Domain.enums;
using MediatR;
using System.ComponentModel.DataAnnotations;

namespace Application.Requests.Commands.CreateRequestWithExperience
{
    public class CreateRequestWithExperienceCommand : IRequest<CreateRequestWithExperienceResult>
    {
        // Request fields
        public int ClientId { get; set; }
        public DateTime Date { get; set; }
        public string? ReasonRequest { get; set; }
        public string? NecessaryFunds { get; set; }
        public int ManagerId { get; set; }
        public string? InternalInfo { get; set; }
        public Status Status { get; set; } = Status.AtWork;
        public string? ActFilePath { get; set; }
        public DoneWorkActType WorkResultType { get; set; } = DoneWorkActType.None;
        public Document? Document { get; set; }
        public List<Document>? Files { get; set; }
        public int? ParentId { get; set; }
        public RequestType? RequestType { get; set; }

        // Experience fields
        public IEnumerable<int>? WorkersId { get; set; }
        public DateTime? ExperienceDate { get; set; }
        public bool Garant { get; set; } = false;
        public bool IsSubcontractWork { get; set; }
        public string? WorkPlan { get; set; }
        [EnumDataType(typeof(ExperienceDifficultyType))]
        public ExperienceDifficultyType? DifficultyType { get; set; }
        public DateTime? TimeStart { get; set; }
        public DateTime? TimeEnd { get; set; }
        public string? DoneWork { get; set; }
        public string? UsedMaterials { get; set; }
    }

    public class CreateRequestWithExperienceResult
    {
        public int RequestId { get; set; }
        public int ExperienceId { get; set; }
    }
}
