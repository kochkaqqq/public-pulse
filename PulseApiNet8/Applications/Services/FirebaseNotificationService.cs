using Application.Interfaces;
using FirebaseAdmin.Messaging;

namespace Application.Services
{
    public class FirebaseNotificationService : IFirebaseNotificationService
    {
        public async Task SendNotificationAsync(string token, string title, string body,
            Dictionary<string, string>? data = null, CancellationToken ct = default)
        {
            var message = new Message
            {
                Token = token,
                Data = data
            };

            if (!string.IsNullOrEmpty(title) || !string.IsNullOrEmpty(body))
            {
                message.Notification = new Notification
                {
                    Title = title,
                    Body = body
                };
            }

            await FirebaseMessaging.DefaultInstance.SendAsync(message, ct);
        }
    }
}
