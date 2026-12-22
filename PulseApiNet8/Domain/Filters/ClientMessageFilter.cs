using Domain.enums;

namespace Domain.Filters
{
    public class ClientMessageFilter
    {
        public string? ClientPhone { get; set; }
        public ClientMessagePriority? Priority { get; set; }
        public ClientMessageStatus? Status { get; set; }
    }
}
