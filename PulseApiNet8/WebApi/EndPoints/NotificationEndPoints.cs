using Application.Interfaces;
using Domain.DTO;
using Microsoft.AspNetCore.Mvc;

namespace WebApiV2.EndPoints
{
    public static class NotificationEndPoints
    {
        public static void UseNotificationEndPoints(this WebApplication app)
        {
            app.SendNotification();
        }

        private static void SendNotification(this WebApplication app)
        {
            app.MapPost("/notifications/send", static async (
                [FromBody] SendNotificationDTO dto,
                IFirebaseNotificationService service,
                ILogger<Program> logger,
                CancellationToken ct) =>
            {
                try
                {
                    await service.SendNotificationAsync(dto.Token, dto.Title, dto.Body, dto.Data, ct);
                    return Results.Ok(new { message = "Notification sent successfully" });
                }
                catch (Exception ex)
                {
                    logger.LogError(ex, "Failed to send notification");
                    return Results.Problem(detail: ex.Message);
                }
            });
        }
    }
}
