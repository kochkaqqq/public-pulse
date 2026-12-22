using Application.Models.Email;

namespace Application.Interfaces
{
    public interface IEmailService
    {
        Task SendEmailAsync(string toEmail, string subject, string body, bool isHtml = true, CancellationToken ct = default);
        Task SendEmailAsync(string toEmail, string subject, string body, byte[] attachment, string attachmentFileName, bool isHtml = true, CancellationToken ct = default);
        Task SendEmailAsync(EmailMessage message, CancellationToken ct = default);
    }
}
