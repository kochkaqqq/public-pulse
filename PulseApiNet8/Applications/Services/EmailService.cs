using Application.Interfaces;
using Application.Models.Email;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MimeKit;

namespace Application.Services
{
    public class EmailService : IEmailService
    {
        private readonly EmailSettings _settings;
        private readonly ILogger<EmailService> _logger;

        public EmailService(IOptions<EmailSettings> options, ILogger<EmailService> logger)
        {
            _settings = options.Value;
            _logger = logger;
        }

        public async Task SendEmailAsync(string toEmail, string subject, string body, bool isHtml = true, CancellationToken ct = default)
        {
            var message = new EmailMessage(toEmail, subject, body, isHtml);
            await SendEmailAsync(message, ct);
        }

        public async Task SendEmailAsync(string toEmail, string subject, string body, byte[] attachment, string attachmentFileName, bool isHtml = true, CancellationToken ct = default)
        {
            var message = new EmailMessage(toEmail, subject, body, attachment, attachmentFileName, isHtml);
            await SendEmailAsync(message, ct);
        }

        public async Task SendEmailAsync(EmailMessage message, CancellationToken ct = default)
        {
            if (message.To.Count == 0)
            {
                _logger.LogWarning("Email sending skipped: recipient list is empty.");
                return;
            }

            if (string.IsNullOrWhiteSpace(_settings.SmtpHost) || string.IsNullOrWhiteSpace(_settings.Password))
            {
                _logger.LogWarning("Email sending skipped: SmtpHost or Password is not configured in EmailSettings.");
                throw new InvalidOperationException("Настройки почты (SmtpHost или Password) не заполнены в конфигурации сервера.");
            }

            try
            {
                var mimeMessage = new MimeMessage();

                var senderAddress = !string.IsNullOrWhiteSpace(_settings.SenderEmail)
                    ? _settings.SenderEmail
                    : _settings.UserName;

                if (string.IsNullOrWhiteSpace(senderAddress))
                {
                    throw new InvalidOperationException("Адрес отправителя (SenderEmail / UserName) не указан в EmailSettings.");
                }

                mimeMessage.From.Add(new MailboxAddress(_settings.SenderName ?? "Pulse", senderAddress));

                foreach (var recipient in message.To)
                {
                    if (!string.IsNullOrWhiteSpace(recipient))
                    {
                        mimeMessage.To.Add(MailboxAddress.Parse(recipient.Trim()));
                    }
                }

                mimeMessage.Subject = message.Subject;

                var builder = new BodyBuilder();
                if (message.IsHtml)
                {
                    builder.HtmlBody = message.Body;
                }
                else
                {
                    builder.TextBody = message.Body;
                }

                if (message.Attachments != null && message.Attachments.Count > 0)
                {
                    foreach (var att in message.Attachments)
                    {
                        if (att.Content != null && att.Content.Length > 0 && !string.IsNullOrWhiteSpace(att.FileName))
                        {
                            builder.Attachments.Add(att.FileName, att.Content);
                        }
                    }
                }

                if (message.LinkedResources != null && message.LinkedResources.Count > 0)
                {
                    foreach (var lr in message.LinkedResources)
                    {
                        if (lr.Content != null && lr.Content.Length > 0)
                        {
                            var resource = builder.LinkedResources.Add(lr.FileName, lr.Content);
                            if (!string.IsNullOrWhiteSpace(lr.ContentId))
                            {
                                resource.ContentId = lr.ContentId;
                            }
                        }
                    }
                }

                mimeMessage.Body = builder.ToMessageBody();

                using var client = new SmtpClient();

                // Determine SSL/TLS socket options based on port and settings
                var socketOptions = _settings.SmtpPort switch
                {
                    465 => SecureSocketOptions.SslOnConnect,
                    587 => SecureSocketOptions.StartTls,
                    25 or 2525 => SecureSocketOptions.StartTlsWhenAvailable,
                    _ => _settings.UseSsl ? SecureSocketOptions.SslOnConnect : SecureSocketOptions.Auto
                };

                // Connect to SMTP server
                await client.ConnectAsync(_settings.SmtpHost, _settings.SmtpPort, socketOptions, ct);

                // Authenticate
                var loginUser = !string.IsNullOrWhiteSpace(_settings.UserName) ? _settings.UserName : senderAddress;
                // Remove spaces in password if pasted with spaces
                var password = _settings.Password.Trim().Replace(" ", "");
                await client.AuthenticateAsync(loginUser, password, ct);

                // Send email
                await client.SendAsync(mimeMessage, ct);

                // Disconnect gracefully
                await client.DisconnectAsync(true, ct);

                _logger.LogInformation("Email '{Subject}' successfully sent to {Recipients}", message.Subject, string.Join(", ", message.To));
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to send email '{Subject}' to {Recipients}: {ErrorMessage}",
                    message.Subject, string.Join(", ", message.To), ex.Message);
                throw;
            }
        }
    }
}
