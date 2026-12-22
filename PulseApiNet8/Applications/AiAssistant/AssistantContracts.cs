using System.Text.Json;
using Application.Chats;

namespace Application.AiAssistant;

public sealed class AssistantOptions
{
    public bool Enabled { get; set; }
    public string Model { get; set; } = "";
    public string ApiKey { get; set; } = "";
    public string BaseUrl { get; set; } = "https://api.openai.com/v1/";
    public string ResponsesPath { get; set; } = "responses";
    public int MaxOutputTokens { get; set; } = 5000;
    public bool IncludeEncryptedReasoning { get; set; } = true;
    public bool SaveExchangeJson { get; set; } = true;
    public string ExchangeLogDirectory { get; set; } = "logs/ai-assistant";
    public string TimeZone { get; set; } = "Asia/Yekaterinburg";
    public int AttemptTimeoutSeconds { get; set; } = 120;
    public int MaxModelCalls { get; set; } = 8;
    public int MaxToolCalls { get; set; } = 12;
    public int MaxResults { get; set; } = 20;
    public int MaxReferences { get; set; } = 10;
    public int HistoryMessages { get; set; } = 20;
    public int HistoryCharacters { get; set; } = 24000;
    public int MaxAttempts { get; set; } = 3;
    public int Parallelism { get; set; } = 2;
    public int PollSeconds { get; set; } = 2;

    public static bool IsValid(AssistantOptions o)
    {
        try { _ = o.GetResponsesEndpoint(); }
        catch (InvalidOperationException) { return false; }
        try { _ = TimeZoneInfo.FindSystemTimeZoneById(o.TimeZone); }
        catch (Exception e) when (e is TimeZoneNotFoundException or InvalidTimeZoneException or ArgumentException) { return false; }
        return (!o.Enabled || (!string.IsNullOrWhiteSpace(o.Model) && !string.IsNullOrWhiteSpace(o.ApiKey)))
            && (!o.SaveExchangeJson || !string.IsNullOrWhiteSpace(o.ExchangeLogDirectory))
            && o.MaxOutputTokens is >= 1 and <= 100000
            && o.AttemptTimeoutSeconds is >= 10 and <= 600 && o.MaxModelCalls is >= 1 and <= 16
            && o.MaxToolCalls is >= 1 and <= 32 && o.MaxResults is >= 1 and <= 20
            && o.MaxReferences is >= 1 and <= 10 && o.HistoryMessages is >= 1 and <= 20
            && o.HistoryCharacters is >= 4096 and <= 24000 && o.MaxAttempts is >= 1 and <= 3
            && o.Parallelism is >= 1 and <= 8 && o.PollSeconds is >= 1 and <= 60;
    }

    public Uri GetResponsesEndpoint()
    {
        if (!Uri.TryCreate(BaseUrl, UriKind.Absolute, out var root)
            || (root.Scheme != Uri.UriSchemeHttps && root.Scheme != Uri.UriSchemeHttp)
            || root.UserInfo.Length != 0 || root.Query.Length != 0 || root.Fragment.Length != 0
            || string.IsNullOrWhiteSpace(ResponsesPath) || ResponsesPath.StartsWith('/')
            || ResponsesPath.Contains('\\') || ResponsesPath.Contains('?') || ResponsesPath.Contains('#')
            || !Uri.TryCreate(ResponsesPath, UriKind.Relative, out var path))
            throw new InvalidOperationException("Invalid AiAssistant BaseUrl or ResponsesPath.");
        var directory = new Uri(root.AbsoluteUri.TrimEnd('/') + "/");
        var endpoint = new Uri(directory, path);
        if (!directory.IsBaseOf(endpoint)) throw new InvalidOperationException("ResponsesPath must stay within BaseUrl.");
        return endpoint;
    }

    public void EnsureEnabled()
    {
        if (!Enabled) throw new ChatException(503, "assistant_disabled", "ИИ-помощник временно недоступен.");
    }
}

public sealed class AssistantExchangeContext
{
    public Guid? RunId { get; set; }
    public Guid? ChatId { get; set; }
    public Guid? QuestionMessageId { get; set; }
    public int? Attempt { get; set; }
    public int? ModelCall { get; set; }
}

public record AssistantReference(string EntityType, int EntityId, string Title, bool IsArchive,
    int? ParentExperienceId, string Url, string Evidence);
public record AssistantEntity(AssistantReference Reference, JsonElement Data);
public record WorkerMatch(int Id, string Name);
public record AssistantSearchHit(AssistantReference Reference, JsonElement Data);
public record SearchResult(IReadOnlyList<AssistantSearchHit> Items, bool Partial, string? Explanation, bool HasMore);
public record AssistantRunDto(Guid Id, Guid ChatId, Guid QuestionMessageId, Guid? AnswerMessageId,
    string Status, int Attempts, string? ErrorCode, DateTime CreatedAt, DateTime? FinishedAt);
public record ModelTool(string Name, string Description, JsonElement Parameters);
public record ModelCall(string CallId, string Name, string Arguments);
public record ModelTurn(IReadOnlyList<JsonElement> Output, IReadOnlyList<ModelCall> Calls,
    string? Text, long InputTokens, long OutputTokens, string? RequestId = null);
public record AssistantAnswer(string Text, IReadOnlyList<AssistantReference> References,
    long InputTokens, long OutputTokens, int ModelCalls, int ToolCalls);
public record AssistantUsage(long InputTokens, long OutputTokens, int ModelCalls, int ToolCalls);

public interface IAiModelClient
{
    Task<ModelTurn> RespondAsync(string instructions, IReadOnlyList<JsonElement> input,
        IReadOnlyList<ModelTool> tools, CancellationToken ct);
}

public sealed record AssistantFailureDetails(int? HttpStatus = null, string? RequestId = null,
    string? ProviderCode = null, string? ProviderType = null, string? Parameter = null,
    string? NetworkError = null, string? CauseType = null, string? ResponseStatus = null);

public sealed class AssistantModelException(string code, bool transient = false, TimeSpan? retryAfter = null,
    AssistantFailureDetails? details = null, string? correction = null)
    : Exception(code)
{
    public string Code { get; } = code;
    public bool Transient { get; } = transient;
    public TimeSpan? RetryAfter { get; } = retryAfter;
    public AssistantFailureDetails? Details { get; } = details;
    public string? Correction { get; } = correction;
}

public static class AssistantJson
{
    public static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web);
    public static JsonElement Element(object value) => JsonSerializer.SerializeToElement(value, Options);
    public static string Serialize(object value) => JsonSerializer.Serialize(value, Options);
}
