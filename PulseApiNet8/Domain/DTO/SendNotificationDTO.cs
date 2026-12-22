namespace Domain.DTO
{
    public class SendNotificationDTO
    {
        public string Token { get; set; } = null!;
        public string Title { get; set; } = null!;
        public string Body { get; set; } = null!;
        public Dictionary<string, string>? Data { get; set; }
    }
}
