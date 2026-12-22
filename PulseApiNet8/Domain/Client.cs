using Domain.Interfaces;
using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace Domain
{
	public class Client : IValidatableObject, IArchivable
	{
		public int ClientId { get; set; }
		public string Name { get; set; } = string.Empty;
		public string Address { get; set; } = string.Empty;
		public string Contact { get; set; } = string.Empty;
		[JsonPropertyName("email")]
		public string EMail { get; set; } = string.Empty;
		public string Phone { get; set; } = string.Empty;
		public string? InternalInfo { get; set; }
		public string? AdditionalInfo { get; set; }
		public DateTime CreatedDate { get; set; }

		public int? ParentId { get; set; }
		public Client? Parent { get; set; }
		public ICollection<Client> Children { get; set; } = new List<Client>();

		[JsonIgnore]
		public ICollection<Request>? Requests { get; set; }

		[JsonIgnore]
		public ICollection<PlannedMaintenance> PlannedMaintenances { get; set; } = new List<PlannedMaintenance>();

		[JsonIgnore]
		public bool IsArchive { get; set; } = false;

		public override bool Equals(object? obj)
		{
			if (obj is Client client)
				return this.ClientId == client.ClientId;
			return false;
		}

		public override int GetHashCode()
		{
			return ClientId.GetHashCode();
		}

		public override string ToString()
		{
			return Name;
		}

		public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
		{
			yield break;
		}
	}
}
