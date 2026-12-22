using System.Net;
using System.Text;
using System.Text.Json;
using Application.AiAssistant;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using WebApi.Services;
using Xunit;

namespace PulseApi.AiAssistant.Tests;

public sealed class ExchangeFileTests : IDisposable
{
    private readonly string root = Path.Combine(Path.GetTempPath(), "pulse-assistant-exchange-test-" + Guid.NewGuid().ToString("N"));
    private readonly AssistantOptions settings = new() { Enabled = true, Model = "test-model", ApiKey = "test-secret-value" };
    private string[] Files => Directory.Exists(root) ? Directory.GetFiles(root, "*.json", SearchOption.AllDirectories) : [];
    private AssistantExchangeFileStore Store() => new(new Environment(root), Options.Create(settings), NullLogger<AssistantExchangeFileStore>.Instance, TimeProvider.System);
    private static HttpResponseMessage Response(string body, HttpStatusCode status = HttpStatusCode.OK, string type = "application/json")
        => new(status) { Content = new StringContent(body, Encoding.UTF8, type) };
    private const string Success = """{"status":"completed","output":[{"type":"function_call","call_id":"c1","name":"submit_answer","arguments":"{\"text\":\"Выезд найден\",\"references\":[]}"}],"usage":{"input_tokens":10,"output_tokens":5}}""";

    [Fact]
    public async Task Request_is_saved_before_sending_and_response_updates_the_same_correlated_file()
    {
        var context = new AssistantExchangeContext { RunId = Guid.NewGuid(), ChatId = Guid.NewGuid(), QuestionMessageId = Guid.NewGuid(), Attempt = 2, ModelCall = 3 };
        var transport = new Transport(async (request, _) => {
            using var before = JsonDocument.Parse(await File.ReadAllTextAsync(Assert.Single(Files)));
            Assert.Equal(context.RunId, before.RootElement.GetProperty("runId").GetGuid());
            Assert.Equal(JsonValueKind.Null, before.RootElement.GetProperty("finishedAt").ValueKind);
            Assert.Equal("Какие выезды были 2 ноября?", before.RootElement.GetProperty("request").GetProperty("input")[0].GetProperty("content").GetString());
            Assert.Equal("test-secret-value", request.Headers.Authorization!.Parameter);
            var response = Response(Success); response.Headers.Add("x-request-id", "provider-123"); return response;
        });
        var client = new OpenAiModelClient(new HttpClient(transport), Options.Create(settings), Store(), context);
        await client.RespondAsync("Ищи по базе", [AssistantJson.Element(new { role = "user", content = "Какие выезды были 2 ноября?" })], AssistantTools.All, default);
        var text = await File.ReadAllTextAsync(Assert.Single(Files)); using var document = JsonDocument.Parse(text); var log = document.RootElement;
        Assert.Equal(200, log.GetProperty("httpStatus").GetInt32()); Assert.Equal("provider-123", log.GetProperty("providerRequestId").GetString());
        Assert.Equal("completed", log.GetProperty("response").GetProperty("status").GetString());
        Assert.Equal("submit_answer", log.GetProperty("response").GetProperty("output")[0].GetProperty("name").GetString());
        Assert.Equal(2, log.GetProperty("attempt").GetInt32()); Assert.Equal(3, log.GetProperty("modelCall").GetInt32());
        Assert.NotEqual(JsonValueKind.Null, log.GetProperty("finishedAt").ValueKind);
        Assert.Contains("Ищи по базе", text); Assert.DoesNotContain(settings.ApiKey, text);
    }

    [Fact]
    public async Task Provider_errors_and_non_json_gateway_bodies_are_preserved_without_keys()
    {
        var transport = new Transport((_, _) => Task.FromResult(Response("<html>Bad gateway test-secret-value</html>", HttpStatusCode.BadGateway, "text/html")));
        var client = new OpenAiModelClient(new HttpClient(transport), Options.Create(settings), Store());
        await Assert.ThrowsAsync<AssistantModelException>(() => client.RespondAsync("test", [], AssistantTools.All, default));
        using var document = JsonDocument.Parse(await File.ReadAllTextAsync(Assert.Single(Files))); var log = document.RootElement;
        Assert.Equal(502, log.GetProperty("httpStatus").GetInt32()); Assert.Contains("Bad gateway [REDACTED]", log.GetProperty("responseText").GetString());
        Assert.Equal("openai_request_failed", log.GetProperty("errorCode").GetString());
    }

    [Fact]
    public async Task Secrets_are_masked_in_nested_json_without_changing_the_actual_request()
    {
        var transport = new Transport(async (request, _) => {
            Assert.Contains(settings.ApiKey, await request.Content!.ReadAsStringAsync());
            return Response("""{"error":{"message":"echo test-secret-value","api_key":"another-secret","nested":{"Authorization":"Bearer another-secret"}}}""", HttpStatusCode.BadRequest);
        });
        var client = new OpenAiModelClient(new HttpClient(transport), Options.Create(settings), Store());
        await Assert.ThrowsAsync<AssistantModelException>(() => client.RespondAsync("echo test-secret-value", [], AssistantTools.All, default));
        var text = await File.ReadAllTextAsync(Assert.Single(Files));
        Assert.DoesNotContain(settings.ApiKey, text); Assert.DoesNotContain("another-secret", text);
        Assert.Contains("[REDACTED]", text); Assert.Contains("echo", text);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Network_failures_and_cancellation_complete_the_diagnostic_file(bool cancel)
    {
        var transport = new Transport(async (_, ct) => {
            if (cancel) await Task.Delay(Timeout.Infinite, ct);
            throw new HttpRequestException("private error test-secret-value");
        });
        var client = new OpenAiModelClient(new HttpClient(transport), Options.Create(settings), Store());
        using var budget = new CancellationTokenSource(TimeSpan.FromMilliseconds(100));
        await Assert.ThrowsAnyAsync<Exception>(() => client.RespondAsync("test", [], AssistantTools.All, budget.Token));
        var text = await File.ReadAllTextAsync(Assert.Single(Files)); using var document = JsonDocument.Parse(text); var log = document.RootElement;
        Assert.Equal(cancel ? "request_cancelled" : "openai_network_error", log.GetProperty("errorCode").GetString());
        Assert.NotEqual(JsonValueKind.Null, log.GetProperty("finishedAt").ValueKind);
        Assert.DoesNotContain("private error", text); Assert.DoesNotContain(settings.ApiKey, text);
    }

    [Fact]
    public async Task Concurrent_calls_have_separate_valid_files()
    {
        var client = new OpenAiModelClient(new HttpClient(new Transport((_, _) => Task.FromResult(Response(Success)))), Options.Create(settings), Store());
        await Task.WhenAll(Enumerable.Range(0, 6).Select(i => client.RespondAsync("call-" + i, [], AssistantTools.All, default)));
        Assert.Equal(6, Files.Length);
        var requests = new List<string>();
        foreach (var file in Files) { using var doc = JsonDocument.Parse(await File.ReadAllTextAsync(file)); requests.Add(doc.RootElement.GetProperty("request").GetProperty("instructions").GetString()!); }
        Assert.Equal(6, requests.Distinct().Count());
        Assert.Empty(Directory.GetFiles(root, "*.tmp", SearchOption.AllDirectories));
    }

    [Fact]
    public async Task Disabled_capture_does_not_create_files()
    {
        settings.SaveExchangeJson = false;
        var client = new OpenAiModelClient(new HttpClient(new Transport((_, _) => Task.FromResult(Response(Success)))), Options.Create(settings), Store());
        await client.RespondAsync("test", [], AssistantTools.All, default); Assert.Empty(Files);
    }

    [Fact]
    public async Task Unwritable_log_directory_does_not_break_model_calls()
    {
        Directory.CreateDirectory(root); await File.WriteAllTextAsync(Path.Combine(root, "blocked"), "not a directory");
        settings.ExchangeLogDirectory = "blocked";
        var client = new OpenAiModelClient(new HttpClient(new Transport((_, _) => Task.FromResult(Response(Success)))), Options.Create(settings), Store());
        var turn = await client.RespondAsync("test", [], AssistantTools.All, default); Assert.Single(turn.Calls); Assert.Empty(Files);
    }

    public void Dispose()
    {
        var parent = Path.GetFullPath(Path.GetTempPath()).TrimEnd(Path.DirectorySeparatorChar);
        if (Path.GetDirectoryName(root) != parent || !Path.GetFileName(root).StartsWith("pulse-assistant-exchange-test-", StringComparison.Ordinal))
            throw new InvalidOperationException("Unexpected test log directory.");
        if (Directory.Exists(root)) Directory.Delete(root, recursive: true);
    }

    private sealed class Environment(string root) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Testing";
        public string ApplicationName { get; set; } = "ExchangeFileTests";
        public string ContentRootPath { get; set; } = root;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
    private sealed class Transport(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> send) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) => send(request, cancellationToken);
    }
}
