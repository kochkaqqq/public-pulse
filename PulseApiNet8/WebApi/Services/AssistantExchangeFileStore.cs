using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using Application.AiAssistant;
using Microsoft.Extensions.Options;

namespace WebApi.Services;

public sealed class AssistantExchangeFileStore(IHostEnvironment environment, IOptions<AssistantOptions> options,
    ILogger<AssistantExchangeFileStore> logger, TimeProvider clock)
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web) {
        WriteIndented = true, Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping
    };

    public AssistantExchangeLog? Begin(Uri endpoint, string requestJson, AssistantExchangeContext? context)
        => options.Value.SaveExchangeJson ? new() {
            StartedAt = clock.GetUtcNow(), Endpoint = endpoint.AbsoluteUri, Request = Parse(requestJson),
            RunId = context?.RunId, ChatId = context?.ChatId, QuestionMessageId = context?.QuestionMessageId,
            Attempt = context?.Attempt, ModelCall = context?.ModelCall
        } : null;

    public void Response(AssistantExchangeLog? entry, int status, string? requestId, string? contentType, string text)
    {
        if (entry == null) return;
        entry.HttpStatus = status; entry.ProviderRequestId = requestId; entry.ResponseContentType = contentType;
        try { entry.Response = Parse(text); }
        catch (JsonException) { entry.ResponseText = text; }
    }

    public void Finish(AssistantExchangeLog? entry, Exception? error = null)
    {
        if (entry == null) return;
        entry.FinishedAt = clock.GetUtcNow();
        if (error != null)
        {
            entry.ErrorCode = error is AssistantModelException model ? model.Code
                : error is OperationCanceledException ? "request_cancelled" : "model_request_failed";
            entry.ExceptionType = error.GetType().Name;
        }
    }

    public async Task SaveAsync(AssistantExchangeLog? entry)
    {
        if (entry == null) return;
        string? temporary = null;
        try
        {
            var directory = Path.GetFullPath(options.Value.ExchangeLogDirectory, environment.ContentRootPath);
            directory = Path.Combine(directory, entry.StartedAt.ToString("yyyy-MM-dd"));
            Directory.CreateDirectory(directory);
            var file = Path.Combine(directory, $"{entry.StartedAt:HHmmssfff}_{entry.RunId?.ToString() ?? "direct"}_attempt{entry.Attempt ?? 0}_call{entry.ModelCall ?? 0}_{entry.ExchangeId:N}.json");
            temporary = file + ".tmp";
            using var buffer = new MemoryStream();
            using (var writer = new Utf8JsonWriter(buffer, new() { Indented = true, Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping }))
                WriteRedacted(JsonSerializer.SerializeToElement(entry, JsonOptions), writer, options.Value.ApiKey);
            // A cancelled model call must still leave its diagnostic file; bound this separate IO operation.
            using var budget = new CancellationTokenSource(TimeSpan.FromSeconds(5));
            await File.WriteAllTextAsync(temporary, Encoding.UTF8.GetString(buffer.ToArray()), new UTF8Encoding(false), budget.Token);
            File.Move(temporary, file, overwrite: true);
        }
        catch (Exception error)
        {
            logger.LogWarning("Assistant JSON exchange save failed: ExchangeId {ExchangeId}; RunId {RunId}; ExceptionType {ExceptionType}",
                entry.ExchangeId, entry.RunId, error.GetType().Name);
        }
        finally
        {
            if (temporary != null)
                try { File.Delete(temporary); } catch (Exception) { /* Logging must not affect the chat request. */ }
        }
    }

    private static JsonElement Parse(string json) { using var document = JsonDocument.Parse(json); return document.RootElement.Clone(); }
    private static string Redact(string text, string secret) => string.IsNullOrEmpty(secret) ? text : text.Replace(secret, "[REDACTED]", StringComparison.Ordinal);
    private static void WriteRedacted(JsonElement element, Utf8JsonWriter writer, string secret)
    {
        switch (element.ValueKind)
        {
            case JsonValueKind.Object:
                writer.WriteStartObject();
                foreach (var property in element.EnumerateObject())
                {
                    writer.WritePropertyName(Redact(property.Name, secret));
                    if (property.Name.Equals("authorization", StringComparison.OrdinalIgnoreCase)
                        || property.Name.Replace("_", "").Replace("-", "").ToLowerInvariant() is "apikey" or "accesstoken" or "refreshtoken")
                        writer.WriteStringValue("[REDACTED]");
                    else WriteRedacted(property.Value, writer, secret);
                }
                writer.WriteEndObject(); break;
            case JsonValueKind.Array:
                writer.WriteStartArray(); foreach (var item in element.EnumerateArray()) WriteRedacted(item, writer, secret); writer.WriteEndArray(); break;
            case JsonValueKind.String: writer.WriteStringValue(Redact(element.GetString()!, secret)); break;
            default: element.WriteTo(writer); break;
        }
    }
}

public sealed class AssistantExchangeLog
{
    public int SchemaVersion { get; } = 1;
    public Guid ExchangeId { get; } = Guid.NewGuid();
    public Guid? RunId { get; init; }
    public Guid? ChatId { get; init; }
    public Guid? QuestionMessageId { get; init; }
    public int? Attempt { get; init; }
    public int? ModelCall { get; init; }
    public DateTimeOffset StartedAt { get; init; }
    public DateTimeOffset? FinishedAt { get; set; }
    public string Endpoint { get; init; } = "";
    public JsonElement Request { get; init; }
    public int? HttpStatus { get; set; }
    public string? ProviderRequestId { get; set; }
    public string? ResponseContentType { get; set; }
    public JsonElement? Response { get; set; }
    public string? ResponseText { get; set; }
    public string? ErrorCode { get; set; }
    public string? ExceptionType { get; set; }
}
