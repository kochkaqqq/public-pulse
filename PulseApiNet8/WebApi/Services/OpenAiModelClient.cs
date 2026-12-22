using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using Application.AiAssistant;
using Microsoft.Extensions.Options;

namespace WebApi.Services;

public sealed class OpenAiModelClient(HttpClient http, IOptions<AssistantOptions> options,
    AssistantExchangeFileStore? exchangeFiles = null, AssistantExchangeContext? exchangeContext = null) : IAiModelClient
{
    public async Task<ModelTurn> RespondAsync(string instructions, IReadOnlyList<JsonElement> input,
        IReadOnlyList<ModelTool> tools, CancellationToken ct)
    {
        var o = options.Value;
        using var request = new HttpRequestMessage(HttpMethod.Post, o.GetResponsesEndpoint());
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", o.ApiKey);
        var body = new Dictionary<string, object> {
            ["model"] = o.Model, ["instructions"] = instructions, ["input"] = input,
            ["store"] = false, ["parallel_tool_calls"] = false, ["tool_choice"] = "required", ["max_output_tokens"] = o.MaxOutputTokens,
            ["tools"] = tools.Select(t => new { type = "function", name = t.Name, description = t.Description, parameters = t.Parameters, strict = true })
        };
        if (tools.Count == 1 && tools[0].Name == "submit_answer")
            body["tool_choice"] = new { type = "function", name = "submit_answer" };
        if (o.IncludeEncryptedReasoning) body["include"] = new[] { "reasoning.encrypted_content" };
        var requestJson = AssistantJson.Serialize(body);
        request.Content = new StringContent(requestJson, Encoding.UTF8, "application/json");
        var entry = exchangeFiles?.Begin(request.RequestUri!, requestJson, exchangeContext);
        if (exchangeFiles != null) await exchangeFiles.SaveAsync(entry);
        try { return await SendAsync(request, o, entry, ct); }
        catch (Exception error) { exchangeFiles?.Finish(entry, error); throw; }
        finally
        {
            if (entry?.FinishedAt == null) exchangeFiles?.Finish(entry);
            if (exchangeFiles != null) await exchangeFiles.SaveAsync(entry);
        }
    }

    private async Task<ModelTurn> SendAsync(HttpRequestMessage request, AssistantOptions o, AssistantExchangeLog? entry, CancellationToken ct)
    {
        HttpResponseMessage response;
        try { response = await http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, ct); }
        catch (HttpRequestException e) { throw new AssistantModelException("openai_network_error", true,
            details: new(NetworkError: e.HttpRequestError.ToString(), CauseType: e.GetBaseException().GetType().Name)); }
        using (response)
        {
            var requestId = response.Headers.TryGetValues("x-request-id", out var ids) ? SafeMetadata(ids.FirstOrDefault(), o.ApiKey) : null;
            if (entry != null)
            {
                entry.HttpStatus = (int)response.StatusCode; entry.ProviderRequestId = requestId;
                entry.ResponseContentType = response.Content.Headers.ContentType?.ToString();
            }
            string responseText;
            try { responseText = await response.Content.ReadAsStringAsync(ct); }
            catch (Exception e) when (e is HttpRequestException or IOException)
            { throw new AssistantModelException("openai_network_error", true, details: new(HttpStatus: (int)response.StatusCode, RequestId: requestId,
                NetworkError: e is HttpRequestException h ? h.HttpRequestError.ToString() : "ResponseReadError", CauseType: e.GetBaseException().GetType().Name)); }
            exchangeFiles?.Response(entry, (int)response.StatusCode, requestId, response.Content.Headers.ContentType?.ToString(), responseText);
            if (!response.IsSuccessStatusCode)
            {
                var retry = response.Headers.RetryAfter?.Delta;
                if (retry == null && response.Headers.RetryAfter?.Date is { } date) retry = date - DateTimeOffset.UtcNow;
                var details = new AssistantFailureDetails(HttpStatus: (int)response.StatusCode, RequestId: requestId);
                try
                {
                    // Operational ILogger records only safe metadata; the optional JSON exchange file holds the full response.
                    using var errorDoc = JsonDocument.Parse(responseText);
                    if (errorDoc.RootElement.TryGetProperty("error", out var error) && error.ValueKind == JsonValueKind.Object)
                        details = details with { ProviderCode = ErrorField(error, "code", o.ApiKey), ProviderType = ErrorField(error, "type", o.ApiKey), Parameter = ErrorField(error, "param", o.ApiKey) };
                }
                catch (Exception e) when (e is JsonException or InvalidOperationException or IOException or HttpRequestException) { /* HTTP status still identifies the failure. */ }
                throw new AssistantModelException(response.StatusCode == HttpStatusCode.TooManyRequests ? "openai_rate_limited" : "openai_request_failed",
                    response.StatusCode == HttpStatusCode.TooManyRequests || (int)response.StatusCode >= 500, retry, details);
            }
            try
            {
                using var doc = JsonDocument.Parse(responseText);
                var root = doc.RootElement;
                var status = root.GetProperty("status").GetString();
                if (status != "completed") throw new AssistantModelException("openai_incomplete",
                    details: new(HttpStatus: (int)response.StatusCode, RequestId: requestId, ResponseStatus: SafeMetadata(status, o.ApiKey)));
                var output = root.GetProperty("output").EnumerateArray().Select(x => x.Clone()).ToArray();
                var calls = output.Where(x => x.GetProperty("type").GetString() == "function_call")
                    .Select(x => new ModelCall(x.GetProperty("call_id").GetString()!, x.GetProperty("name").GetString()!, x.GetProperty("arguments").GetString()!)).ToArray();
                var usage = root.GetProperty("usage");
                return new(output, calls, null, usage.GetProperty("input_tokens").GetInt64(), usage.GetProperty("output_tokens").GetInt64(), requestId);
            }
            catch (Exception e) when (e is JsonException or KeyNotFoundException or InvalidOperationException)
            { throw new AssistantModelException("openai_invalid_response", details: new(HttpStatus: (int)response.StatusCode, RequestId: requestId, CauseType: e.GetType().Name)); }
            catch (Exception e) when (e is HttpRequestException or IOException)
            { throw new AssistantModelException("openai_network_error", true, details: new(HttpStatus: (int)response.StatusCode, RequestId: requestId,
                NetworkError: e is HttpRequestException httpError ? httpError.HttpRequestError.ToString() : "ResponseReadError", CauseType: e.GetBaseException().GetType().Name)); }
        }
    }

    private static string? ErrorField(JsonElement error, string name, string secret)
        => error.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? SafeMetadata(value.GetString(), secret) : null;

    private static string? SafeMetadata(string? value, string secret)
    {
        if (string.IsNullOrEmpty(value) || value.Length > 160 || (!string.IsNullOrEmpty(secret) && value.Contains(secret, StringComparison.Ordinal))) return null;
        return value.All(c => char.IsAsciiLetterOrDigit(c) || "_.:-[]/".Contains(c)) ? value : null;
    }
}
