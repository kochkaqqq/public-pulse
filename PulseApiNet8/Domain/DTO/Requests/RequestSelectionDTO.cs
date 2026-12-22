namespace Domain.DTO.Requests
{
	public class RequestSelectionDTO
	{
		public int RequestId { get; set; }
		public int ClientId { get; set; }
		public string ClientName { get; set; } = string.Empty;
		public string RequestTitle { get; set; } = string.Empty;
		public Domain.enums.RequestType RequestType { get; set; }

		public override string ToString()
		{
			return RequestTitle;
		}
	}
}
