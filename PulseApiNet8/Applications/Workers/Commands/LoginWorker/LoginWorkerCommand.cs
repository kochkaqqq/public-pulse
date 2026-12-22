using MediatR;

namespace Application.Workers.Commands.LoginWorker
{
    public class LoginWorkerCommand : IRequest<Domain.DTO.Auth.WorkerLoginResponse>
    {
        public string ApiKey { get; set; } = string.Empty;
    }
}