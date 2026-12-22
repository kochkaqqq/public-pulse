using Domain.enums;

namespace Domain
{
    public class ClientMessage
    {
        public int Id { get; set; }
        public string FirstName { get; set; } = null!;
        public string? LastName { get; set; }
        public string? Surname { get; set; }
        public string PhoneNumber { get; set; } = null!;
        public string? TgUsername { get; set; }
        public ClientConnectionMethod ConnectionMethod { get; set; } = ClientConnectionMethod.Phone;
        public string Address { get; set; } = null!;
        public string MessageText { get; set; } = null!;
        public ClientMessagePriority Priority { get; set; } 
        public bool IsDeal { get; set; } 
        public DateTime CreatedAt { get; set; }
        public ClientMessageStatus Status { get; set; }
    }
}
