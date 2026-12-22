namespace Application.Models.Email
{
    public class EmailSettings
    {
        public string SmtpHost { get; set; } = "smtp.mail.ru";
        public int SmtpPort { get; set; } = 465;
        public bool UseSsl { get; set; } = true;
        public string SenderEmail { get; set; } = string.Empty;
        public string SenderName { get; set; } = "Pulse";
        public string UserName { get; set; } = string.Empty;
        public string Password { get; set; } = string.Empty;
    }
}
