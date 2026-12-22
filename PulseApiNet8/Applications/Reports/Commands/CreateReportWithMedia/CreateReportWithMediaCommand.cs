using Domain;
using MediatR;

namespace Application.Reports.Commands.CreateReportWithMedia
{
	public class CreateReportWithMediaCommand : IRequest
	{
		public Report Report { get; set; }
		public List<MediaFile> Files { get; set; }

		public string SavePath { get; set; }
	}
}
