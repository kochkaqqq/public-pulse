namespace Domain.DTO
{
	public class ClientListElementDTO 
	{
		public int ClientId { get; set; }
		public string Name { get; set; } = string.Empty;
		public string Contact { get; set; } = string.Empty;
		public int? ParentId { get; set; }
		public bool IsArchive { get; set; } = false;
	}
}
