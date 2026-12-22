using Domain;
using MediatR;


namespace Application.Objects.Commands.UpdateObject
{
    public class UpdateObjectCommand : IRequest<Client>
    {
        public int ClientId { get; set; }
        public string Name { get; set; } = string.Empty;
        public string Address { get; set; } = string.Empty;
        public string Contact { get; set; } = string.Empty;
        public string Phone { get; set; } = string.Empty;
        public string Email { get; set; } = string.Empty;
        public string? InternalInfo { get; set; }
        public string? AdditionalInfo { get; set; }
        public int? ParentId { get; set; }
    }
}
