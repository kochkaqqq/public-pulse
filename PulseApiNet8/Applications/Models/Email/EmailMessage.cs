namespace Application.Models.Email
{
    public class EmailAttachment
    {
        public string FileName { get; set; } = string.Empty;
        public byte[] Content { get; set; } = Array.Empty<byte>();
        public string ContentType { get; set; } = "application/octet-stream";
    }

    public class EmailLinkedResource
    {
        public string ContentId { get; set; } = string.Empty;
        public string FileName { get; set; } = string.Empty;
        public byte[] Content { get; set; } = Array.Empty<byte>();
        public string ContentType { get; set; } = "image/png";
    }

    public class EmailMessage
    {
        public List<string> To { get; set; } = new();
        public string Subject { get; set; } = string.Empty;
        public string Body { get; set; } = string.Empty;
        public bool IsHtml { get; set; } = true;
        public List<EmailAttachment> Attachments { get; set; } = new();
        public List<EmailLinkedResource> LinkedResources { get; set; } = new();

        public EmailMessage() { }

        public EmailMessage(string toEmail, string subject, string body, bool isHtml = true)
        {
            To.Add(toEmail);
            Subject = subject;
            Body = body;
            IsHtml = isHtml;
        }

        public EmailMessage(string toEmail, string subject, string body, byte[] attachment, string attachmentFileName, bool isHtml = true)
        {
            To.Add(toEmail);
            Subject = subject;
            Body = body;
            IsHtml = isHtml;
            Attachments.Add(new EmailAttachment
            {
                FileName = attachmentFileName,
                Content = attachment
            });
        }
    }
}
