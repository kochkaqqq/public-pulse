using Domain.Interfaces;
using System.Text.Json.Serialization;

namespace Domain
{
	public class Manager : IArchivable
	{
		public int ManagerId { get; set; }
		public string Name { get; set; } = string.Empty;
		public string Description { get; set; } = string.Empty;
		[JsonIgnore]
		public ICollection<Request>? Requests { get; set; }
		[JsonIgnore]
		public string ApiKey { get; set; } = string.Empty;

		/// <summary>Linked account in Admins (unified identity). Null until first login by API key.</summary>
		public int? AdminId { get; set; }

		[JsonIgnore]
		public Admin? Admin { get; set; }

		public bool IsArchive { get; set; } = false;

		public override string ToString()
		{
			return Name;
		}
	}
}
