using Domain.DTO;

namespace Domain.DTO.Auth
{
    public class WorkerLoginResponse
    {
        public string AccessToken { get; set; } = string.Empty;
        public string RefreshToken { get; set; } = string.Empty;
        public WorkerDTO Worker { get; set; } = new();
    }
}