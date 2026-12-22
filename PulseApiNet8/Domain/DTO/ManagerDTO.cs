namespace Domain.DTO
{
	public class ManagerDTO
	{
		public int Id { get; set; }
		public string Name { get; set; } = string.Empty;
        public bool IsArchive { get; set; }
		public string Description { get; set; } = string.Empty;
		public int? AdminId { get; set; }

		public override string ToString()
		{
			return Name;
		}
	}
}
