namespace Application.Interfaces
{
    public interface IFirebaseNotificationService
    {
        Task SendNotificationAsync(string token, string title, string body,
            Dictionary<string, string>? data = null, CancellationToken ct = default);
    }
}
