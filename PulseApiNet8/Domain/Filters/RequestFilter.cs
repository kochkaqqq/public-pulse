using Domain.enums;

namespace Domain.Filters
{
	public class RequestFilter
	{
		public int? ClientId { get; set; }
		public string ReasonRequest { get; set; } = string.Empty;
		public string NecessaryFunds { get; set; } = string.Empty;
		public int? ManagerId { get; set; }
		public string InternalInfo { get; set; } = string.Empty;
		public Status Status { get; set; } = Status.None;
		public RequestType? RequestType { get; set; } = null;
		public DoneWorkActType WorkResultType { get; set; } = DoneWorkActType.None;
		public DateTime? FromDate { get; set; }
		public DateTime? ToDate { get; set; }
		public int? WorkerId { get; set; }
		public bool? IsDocAttached { get; set; }
		public bool? IsFileAttached { get; set; }
		public int? AdditionalWorkFilter { get; set; }
		public SearchMode SearchMode { get; set; } = SearchMode.All;
		public string SearchText { get; set; } = string.Empty;
	}
}
