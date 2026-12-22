using Microsoft.AspNetCore.Http;
using System.Text.Json.Serialization;

namespace Domain
{
	public class MediaFile
	{
		public string Name { get; set; } = string.Empty;
		public string Description { get; set; } = string.Empty;
		public string MimeType { get; set; } = string.Empty;
		public string FileLink { get; set; } = string.Empty;

		[JsonIgnore]
		public Report Report { get; set; }
	}
}
