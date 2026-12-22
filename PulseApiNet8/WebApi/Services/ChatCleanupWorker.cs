using Application.Chats;
using Microsoft.Extensions.Options;

namespace WebApi.Services;

public sealed class ChatCleanupWorker(IServiceScopeFactory scopes, IOptionsMonitor<ChatOptions> options,
    ILogger<ChatCleanupWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                if (options.CurrentValue.CleanupEnabled)
                {
                    using var scope = scopes.CreateScope();
                    await scope.ServiceProvider.GetRequiredService<ChatFileService>().CleanupAsync(stoppingToken);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception e) { logger.LogWarning("Chat attachment cleanup failed: {Code}", e.GetType().Name); }
            try { await Task.Delay(TimeSpan.FromSeconds(Math.Clamp(options.CurrentValue.CleanupIntervalSeconds, 10, 3600)), stoppingToken); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
        }
    }
}
