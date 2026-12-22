using Domain.enums;

namespace Domain.DTO.ClientMessages
{
    public class ClientMessageListElementDTO
    {
        public int Id { get; set; }
        public string FirstName { get; set; } = null!;
        public string? LastName { get; set; }
        public string? Surname { get; set; }
        public string Address { get; set; } = null!;
        public string MessageText { get; set; } = null!;
        public string DateCreated { get; set; } = null!;
        public ClientMessageStatus Status { get; set; }
    }
}
