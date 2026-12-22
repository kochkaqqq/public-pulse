using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text.Encodings.Web;
using Application.AiAssistant;
using Application.Chats;
using Application.Interfaces;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using WebApi.Controllers;
using WebApi.Models;
using Xunit;

namespace PulseApi.AiAssistant.Tests;

public sealed class AssistantHttpTests : IAsyncLifetime
{
    private readonly AssistantFixture fixture = new();
    public Task InitializeAsync() => fixture.InitializeAsync();
    public Task DisposeAsync() => fixture.DisposeAsync();

    private Task<IHost> Host(bool enabled = true) => new HostBuilder().ConfigureWebHost(web => web.UseTestServer()
        .ConfigureServices(services => {
            services.AddLogging(); services.AddScoped<IDbContext>(_ => fixture.Open());
            services.AddScoped<ChatAccessPolicy>(); services.AddScoped<ChatService>(); services.AddScoped<ChatFileService>();
            services.AddScoped<ChatDeviceService>(); services.AddScoped<ChatApiFilter>();
            services.AddSingleton<IChatEventPublisher>(fixture.Events); services.AddSingleton<IChatFileStore, NoFiles>();
            services.Configure<ChatOptions>(o => o.Enabled = true); services.AddSingleton(AssistantFixture.Options(enabled));
            services.AddSingleton<TimeProvider>(fixture.Clock);
            services.AddMediatR(c => c.RegisterServicesFromAssembly(typeof(AssistantOptions).Assembly));
            services.AddAuthentication("test").AddScheme<AuthenticationSchemeOptions, TestAuthentication>("test", _ => { });
            services.AddAuthorization(); services.AddControllers().AddApplicationPart(typeof(AssistantController).Assembly);
            services.AddEndpointsApiExplorer(); services.AddSwaggerGen(o => o.CustomSchemaIds(t => t.FullName?.Replace("+", ".") ?? t.Name));
        }).Configure(app => { app.UseSwagger(); app.UseRouting(); app.UseAuthentication(); app.UseAuthorization(); app.UseEndpoints(e => e.MapControllers()); }))
        .StartAsync();

    [Fact]
    public async Task Endpoints_return_real_archived_references_and_protect_personal_history()
    {
        var scene = await fixture.Seed(true); using var host = await Host(); using var client = host.GetTestClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsync("/chats/assistant", null)).StatusCode);
        client.DefaultRequestHeaders.Add("X-Test-Admin", scene.Owner.AdminId.ToString());
        var create = await client.PostAsync("/chats/assistant", null); Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var chat = (await create.Content.ReadFromJsonAsync<ChatDto>())!;
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsync("/chats/assistant", null)).StatusCode);
        var send = await client.PostAsJsonAsync($"/chats/{chat.Id}/messages", new SendMessageBody(Guid.NewGuid(), "Найди выезд", null, null));
        Assert.Equal(HttpStatusCode.Created, send.StatusCode);
        var message = (await send.Content.ReadFromJsonAsync<MessageDto>())!;
        var run = await client.GetFromJsonAsync<AssistantRunDto>($"/chats/{chat.Id}/assistant-runs/{message.AssistantRunId}");
        Assert.Equal("queued", run!.Status);
        var entity = await client.GetFromJsonAsync<AssistantEntity>($"/chats/assistant/entities/experience/{scene.ExperienceId}");
        Assert.True(entity!.Reference.IsArchive);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync(entity.Reference.Url)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync($"/chats/assistant/entities/admin/{scene.Owner.AdminId}")).StatusCode);
        client.DefaultRequestHeaders.Remove("X-Test-Admin"); client.DefaultRequestHeaders.Add("X-Test-Admin", scene.Other.AdminId.ToString());
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/chats/{chat.Id}/assistant-runs/{run.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync(entity.Reference.Url)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/swagger/v1/swagger.json")).StatusCode);
    }

    [Fact]
    public async Task Disabled_assistant_returns_explicit_503()
    {
        var scene = await fixture.Seed(); using var host = await Host(false); using var client = host.GetTestClient();
        client.DefaultRequestHeaders.Add("X-Test-Admin", scene.Owner.AdminId.ToString());
        var response = await client.PostAsync("/chats/assistant", null); Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.Contains("assistant_disabled", await response.Content.ReadAsStringAsync());
    }

    private sealed class TestAuthentication(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
        : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
    {
        protected override Task<AuthenticateResult> HandleAuthenticateAsync()
        {
            if (!Request.Headers.TryGetValue("X-Test-Admin", out var id)) return Task.FromResult(AuthenticateResult.NoResult());
            var identity = new ClaimsIdentity([new Claim("adminId", id.ToString()), new Claim("sessionVersion", "0")], Scheme.Name);
            return Task.FromResult(AuthenticateResult.Success(new(new ClaimsPrincipal(identity), Scheme.Name)));
        }
    }
    private sealed class NoFiles : IChatFileStore
    {
        public Task UploadAsync(string key, Stream content, string contentType, CancellationToken ct) => throw new NotSupportedException();
        public Task<Stream> OpenReadAsync(string key, CancellationToken ct) => throw new NotSupportedException();
        public Task DeleteAsync(string key, CancellationToken ct) => throw new NotSupportedException();
    }
}
