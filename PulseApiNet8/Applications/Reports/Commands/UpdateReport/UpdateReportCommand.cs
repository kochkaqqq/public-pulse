using Domain;
using Domain.DTO.MediaFiles;
using MediatR;
using System;

namespace Application.Reports.Commands.UpdateReport
{
    public class UpdateReportCommand : IRequest<Report>
    {
        public int Id { get; set; }
        public int ExperienceId { get; set; }
        public DateTime? StartTime { get; set; }
        public DateTime? EndTime { get; set; }
        public string? UsedMaterials { get; set; } = null;
        public string? DoneWork { get; set; } = null;
        public bool? IsWorkDone { get; set; }
        public string? RemainWork { get; set; } = null;
		public string? FutureEquipment { get; set; } = null;
        public bool? IsWorkplaceClean { get; set; }
        public bool? IsWorkAccept { get; set; }
		public string? ManagerComment { get; set; }
		public DateTime UpdateOn { get; set; }
		public List<MediaFileDTO>? Files { get; set; }
		public List<string>? FilesToRemove { get; set; }
		public List<UpdateMediaFileDTO>? UpdateMediaFiles { get; set; }
		public bool? IsNotUpdateExperienceReportStatus { get; set; } = false;
		public bool IsWorker { get; set; } = false;
		public List<string> OutRemovedS3Keys { get; set; } = new();
	}
}
