using System.Net;
using System.Text;
using System.Text.Json;
using Application.AiAssistant;
using WebApi.Services;
using Xunit;

namespace PulseApi.AiAssistant.Tests;

public sealed class ModelContractTests
{
    [Theory]
    [InlineData("execute_sql", "{}", "unknown_tool")]
    [InlineData("search_clients", "{\"text\":\"test\",\"sql\":\"select 1\"}", "invalid_tool_arguments")]
    [InlineData("get_entity_details", "{\"entityType\":\"admin\",\"id\":1}", "invalid_tool_arguments")]
    [InlineData("get_entity_details", "{\"entityType\":\"client\",\"id\":1.5}", "invalid_tool_arguments")]
    [InlineData("search_clients", "{\"text\":null}", "invalid_tool_arguments")]
    [InlineData("submit_answer", "{\"text\":\"text\",\"references\":[1]}", "invalid_tool_arguments")]
    [InlineData("search_clients", "{\"text\":\"a\",\"text\":\"b\"}", "invalid_tool_arguments")]
    public void Tool_arguments_are_validated_on_the_server(string tool, string args, string code)
        => Assert.Equal(code, Assert.Throws<AssistantModelException>(() => AssistantTools.Validate(new("call", tool, args))).Code);

    [Fact]
    public async Task Responses_request_has_no_remote_storage_and_preserves_tool_protocol()
    {
        var transport = new Transport(async request => {
            Assert.Equal("https://api.openai.com/v1/responses", request.RequestUri!.ToString());
            Assert.Equal("Bearer", request.Headers.Authorization!.Scheme);
            using var body = JsonDocument.Parse(await request.Content!.ReadAsStringAsync()); var root = body.RootElement;
            Assert.False(root.GetProperty("store").GetBoolean()); Assert.False(root.GetProperty("parallel_tool_calls").GetBoolean());
            Assert.Equal("required", root.GetProperty("tool_choice").GetString());
            Assert.Equal("test-model", root.GetProperty("model").GetString());
            foreach (var tool in root.GetProperty("tools").EnumerateArray())
            {
                Assert.True(tool.GetProperty("strict").GetBoolean());
                Assert.False(tool.GetProperty("parameters").GetProperty("additionalProperties").GetBoolean());
            }
            return Response(HttpStatusCode.OK, """{"status":"completed","output":[{"type":"function_call","call_id":"call_1","name":"search_clients","arguments":"{\"text\":\"Ромашка\"}"}],"usage":{"input_tokens":10,"output_tokens":5}}""");
        });
        var client = new OpenAiModelClient(new HttpClient(transport), AssistantFixture.Options());
        var turn = await client.RespondAsync("instructions", [AssistantJson.Element(new { role = "user", content = "question" })], AssistantTools.All, default);
        Assert.Equal("call_1", Assert.Single(turn.Calls).CallId); Assert.Equal(10, turn.InputTokens); Assert.Equal(5, turn.OutputTokens);
    }

    [Fact]
    public async Task Final_step_explicitly_forces_submit_answer_for_proxy_compatibility()
    {
        var transport = new Transport(async request => {
            using var body = JsonDocument.Parse(await request.Content!.ReadAsStringAsync());
            var choice = body.RootElement.GetProperty("tool_choice");
            Assert.Equal("function", choice.GetProperty("type").GetString());
            Assert.Equal("submit_answer", choice.GetProperty("name").GetString());
            Assert.Equal("submit_answer", Assert.Single(body.RootElement.GetProperty("tools").EnumerateArray()).GetProperty("name").GetString());
            return Response(HttpStatusCode.OK, """{"status":"completed","output":[{"type":"function_call","call_id":"final","name":"submit_answer","arguments":"{\"text\":\"Уточните клиента\",\"references\":[]}"}],"usage":{"input_tokens":10,"output_tokens":5}}""");
        });
        var turn = await new OpenAiModelClient(new HttpClient(transport), AssistantFixture.Options())
            .RespondAsync("", [], AssistantTools.All.Where(t => t.Name == "submit_answer").ToArray(), default);
        Assert.Equal("submit_answer", Assert.Single(turn.Calls).Name);
    }

    [Theory]
    [InlineData(429, true, "openai_rate_limited")]
    [InlineData(500, true, "openai_request_failed")]
    [InlineData(503, true, "openai_request_failed")]
    [InlineData(401, false, "openai_request_failed")]
    [InlineData(400, false, "openai_request_failed")]
    public async Task Provider_errors_use_safe_codes_and_respect_retry_after(int status, bool transient, string code)
    {
        var transport = new Transport(_ => {
            var response = Response((HttpStatusCode)status, "secret provider error details");
            response.Headers.RetryAfter = new(TimeSpan.FromSeconds(90)); return Task.FromResult(response);
        });
        var client = new OpenAiModelClient(new HttpClient(transport), AssistantFixture.Options());
        var error = await Assert.ThrowsAsync<AssistantModelException>(() => client.RespondAsync("", [], AssistantTools.All, default));
        Assert.Equal(code, error.Code); Assert.Equal(transient, error.Transient); Assert.Equal(TimeSpan.FromSeconds(90), error.RetryAfter);
        Assert.DoesNotContain("secret", error.Message);
    }

    [Theory]
    [InlineData("{\"status\":\"incomplete\"}", "openai_incomplete")]
    [InlineData("not json", "openai_invalid_response")]
    [InlineData("{\"status\":\"completed\"}", "openai_invalid_response")]
    public async Task Incomplete_or_invalid_output_is_not_presented_as_an_answer(string body, string code)
    {
        var client = new OpenAiModelClient(new HttpClient(new Transport(_ => Task.FromResult(Response(HttpStatusCode.OK, body)))), AssistantFixture.Options());
        Assert.Equal(code, (await Assert.ThrowsAsync<AssistantModelException>(() => client.RespondAsync("", [], AssistantTools.All, default))).Code);
    }

    [Fact]
    public void Enabled_configuration_requires_credentials_and_bounded_limits()
    {
        Assert.True(AssistantOptions.IsValid(new()));
        Assert.False(AssistantOptions.IsValid(new() { Enabled = true }));
        Assert.False(AssistantOptions.IsValid(new() { MaxResults = 1000 }));
        Assert.False(AssistantOptions.IsValid(new() { TimeZone = "not-a-time-zone" }));
        Assert.True(AssistantOptions.IsValid(AssistantFixture.Options().Value));
    }

    private static HttpResponseMessage Response(HttpStatusCode status, string body) => new(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") };

    [Fact]
    public async Task Provider_diagnostics_include_status_correlation_and_parameter_but_not_body_or_keys()
    {
        var transport = new Transport(_ => {
            var response = Response(HttpStatusCode.BadRequest, """{"error":{"code":"unsupported_parameter","type":"invalid_request_error","param":"include","message":"test-key secret provider body and private customer record"}}""");
            response.Headers.Add("x-request-id", "request-test-123"); return Task.FromResult(response);
        });
        var client = new OpenAiModelClient(new HttpClient(transport), AssistantFixture.Options());
        var failure = await Assert.ThrowsAsync<AssistantModelException>(() => client.RespondAsync("private prompt", [], AssistantTools.All, default));
        Assert.Equal(400, failure.Details!.HttpStatus); Assert.Equal("request-test-123", failure.Details.RequestId);
        Assert.Equal("unsupported_parameter", failure.Details.ProviderCode); Assert.Equal("include", failure.Details.Parameter);
        var serialized = AssistantJson.Serialize(failure.Details);
        Assert.DoesNotContain("test-key", serialized); Assert.DoesNotContain("private", serialized); Assert.DoesNotContain("provider body", serialized);
    }

    [Fact]
    public async Task Gateway_error_metadata_cannot_echo_the_api_key()
    {
        var transport = new Transport(_ => Task.FromResult(Response(HttpStatusCode.Unauthorized,
            """{"error":{"code":"test-key","type":"invalid_request_error","param":"Authorization"}}""")));
        var failure = await Assert.ThrowsAsync<AssistantModelException>(() => new OpenAiModelClient(new HttpClient(transport), AssistantFixture.Options())
            .RespondAsync("", [], AssistantTools.All, default));
        Assert.Null(failure.Details!.ProviderCode);
    }

    [Fact]
    public async Task Network_failure_retains_the_transport_reason_without_exception_message()
    {
        var transport = new Transport(_ => throw new HttpRequestException(HttpRequestError.SecureConnectionError, "secret test-key"));
        var failure = await Assert.ThrowsAsync<AssistantModelException>(() => new OpenAiModelClient(new HttpClient(transport), AssistantFixture.Options())
            .RespondAsync("", [], AssistantTools.All, default));
        Assert.True(failure.Transient); Assert.Equal("SecureConnectionError", failure.Details!.NetworkError);
        Assert.DoesNotContain("secret", AssistantJson.Serialize(failure.Details));
    }

    [Theory]
    [InlineData("https://gateway.example/api/v1", "responses", "https://gateway.example/api/v1/responses")]
    [InlineData("https://gateway.example/api/v1/", "responses", "https://gateway.example/api/v1/responses")]
    [InlineData("http://localhost:8080/openai/", "v1/responses", "http://localhost:8080/openai/v1/responses")]
    public async Task Proxy_endpoint_model_key_and_request_options_come_from_configuration(string baseUrl, string path, string expected)
    {
        var settings = Microsoft.Extensions.Options.Options.Create(new AssistantOptions {
            Enabled = true, BaseUrl = baseUrl, ResponsesPath = path, Model = "proxy-model",
            ApiKey = "proxy-test-key", MaxOutputTokens = 1234, IncludeEncryptedReasoning = false
        });
        Assert.True(AssistantOptions.IsValid(settings.Value));
        var transport = new Transport(async request => {
            Assert.Equal(expected, request.RequestUri!.AbsoluteUri);
            Assert.Equal("proxy-test-key", request.Headers.Authorization!.Parameter);
            using var document = JsonDocument.Parse(await request.Content!.ReadAsStringAsync());
            Assert.Equal("proxy-model", document.RootElement.GetProperty("model").GetString());
            Assert.Equal(1234, document.RootElement.GetProperty("max_output_tokens").GetInt32());
            Assert.False(document.RootElement.TryGetProperty("include", out _));
            return Response(HttpStatusCode.OK, """{"status":"completed","output":[],"usage":{"input_tokens":1,"output_tokens":1}}""");
        });
        await new OpenAiModelClient(new HttpClient(transport), settings).RespondAsync("", [], AssistantTools.All, default);
    }

    [Theory]
    [InlineData("", "responses")]
    [InlineData("ftp://gateway.example/v1", "responses")]
    [InlineData("https://user:password@gateway.example/v1", "responses")]
    [InlineData("https://gateway.example/v1?key=secret", "responses")]
    [InlineData("https://gateway.example/v1", "https://elsewhere.example/responses")]
    [InlineData("https://gateway.example/v1", "/responses")]
    [InlineData("https://gateway.example/v1", "../responses")]
    public void Invalid_connection_settings_are_rejected(string baseUrl, string path)
        => Assert.False(AssistantOptions.IsValid(new() { BaseUrl = baseUrl, ResponsesPath = path }));

    private sealed class Transport(Func<HttpRequestMessage, Task<HttpResponseMessage>> send) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) => send(request);
    }
}
