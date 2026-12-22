using MediatR;

namespace Application.Workers.Commands.UpdateFcmToken
{
    public class UpdateFcmTokenCommand : IRequest
    {
        public int WorkerId { get; set; }
        public string FcmToken { get; set; } = null!;
    }
}
