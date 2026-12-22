using Application.Interfaces;
using Application.Services;
using Microsoft.Extensions.DependencyInjection;

namespace Application
{
    public static class DependencyInjection
    {
        public static IServiceCollection AddApplication(this IServiceCollection services)
        {
            services.AddScoped<IFirebaseNotificationService, FirebaseNotificationService>();
            services.AddScoped<IPasswordHasher, PasswordHasher>();
            services.AddScoped<Application.Accounts.AccountService>();
            services.AddScoped<IEmailService, EmailService>();
            services.AddScoped<Application.Chats.ChatAccessPolicy>();
            services.AddScoped<Application.Chats.ChatService>();
            services.AddScoped<Application.AiAssistant.AssistantOrchestrator>();
            services.AddSingleton(TimeProvider.System);
            services.AddScoped<Application.Chats.ChatLifecycle>();
            services.AddScoped<Application.Chats.ChatDeviceService>();
            return services;
        }
    }
}
