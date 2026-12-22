using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Application.Chats;
using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.IdentityModel.Tokens;
using WebApi.Controllers;
using WebApi.Models;
using WebApi.Services;
using Xunit;

namespace PulseApi.Realtime.Tests;

public class ChatHttpTests(RealtimeFixture fixture) : IClassFixture<RealtimeFixture>
{
    private const string Secret = "chat-tests-only-signing-key-with-at-least-64-characters-1234567890123456";
    private readonly TokenService tokens = new(new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> {
        ["Jwt:Secret"] = Secret, ["Jwt:Issuer"] = "chat-tests", ["Jwt:Audience"] = "chat-tests" }).Build());
    private sealed class NoEvents : IChatEventPublisher { public Task PublishAsync(ChatChange c) => Task.CompletedTask; }
    private sealed class NoFiles : IChatFileStore
    {
        public Task UploadAsync(string key, Stream stream, string type, CancellationToken ct) => throw new NotSupportedException();
        public Task<Stream> OpenReadAsync(string key, CancellationToken ct) => throw new NotSupportedException();
        public Task DeleteAsync(string key, CancellationToken ct) => throw new NotSupportedException();
    }

    private async Task<IHost> Host(bool enabled = true) => await new HostBuilder().ConfigureWebHost(web => web.UseTestServer()
        .ConfigureServices(services => {
            services.AddLogging();
            services.AddScoped<IDbContext>(_ => fixture.Open());
            services.AddScoped<ChatAccessPolicy>(); services.AddScoped<ChatService>(); services.AddScoped<ChatDeviceService>();
            services.AddScoped<ChatFileService>(); services.AddScoped<ChatApiFilter>();
            services.AddSingleton<IChatEventPublisher, NoEvents>(); services.AddSingleton<IChatFileStore, NoFiles>();
            services.Configure<ChatOptions>(o => o.Enabled = enabled);
            services.AddMediatR(c => c.RegisterServicesFromAssembly(typeof(ListChats).Assembly));
            services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o => {
                o.TokenValidationParameters = new TokenValidationParameters { ValidIssuer = "chat-tests", ValidAudience = "chat-tests",
                    IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(Secret)) };
                o.Events = new JwtBearerEvents { OnTokenValidated = async c => {
                    if (!await AccountTokenValidation.IsValidAsync(c.HttpContext.RequestServices.GetRequiredService<IDbContext>(), c.Principal, default)) c.Fail("revoked");
                } };
            });
            services.AddAuthorization();
            services.AddControllers(o => o.Filters.Add<AccountExceptionFilter>()).AddApplicationPart(typeof(ChatsController).Assembly);
            services.AddEndpointsApiExplorer();
            services.AddSwaggerGen(o => o.CustomSchemaIds(t => t.FullName?.Replace("+", ".") ?? t.Name));
        }).Configure(app => { app.UseSwagger(); app.UseRouting(); app.UseAuthentication(); app.UseAuthorization(); app.UseEndpoints(e => e.MapControllers()); }))
        .StartAsync();

    private HttpClient Client(IHost host, int id)
    {
        var client = host.GetTestClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tokens.GenerateAccessToken(id, "tests", new[] { "Worker" }, 0));
        return client;
    }

    [Fact]
    public async Task Http_contract_supports_roundtrip_idempotency_private_errors_and_openapi()
    {
        await using var db = fixture.Open();
        var a = new Admin { Login = Guid.NewGuid().ToString("N") }; var b = new Admin { Login = Guid.NewGuid().ToString("N") };
        var other = new Admin { Login = Guid.NewGuid().ToString("N") }; db.Admins.AddRange(a, b, other); await db.SaveChangesAsync();
        using var host = await Host(); using var client = Client(host, a.AdminId);
        var created = await client.PostAsJsonAsync("/chats/direct", new { peerAdminId = b.AdminId });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var chat = (await created.Content.ReadFromJsonAsync<ChatDto>())!;
        var body = new SendMessageBody(Guid.NewGuid(), "Через HTTP", null, null);
        var sent = await client.PostAsJsonAsync($"/chats/{chat.Id}/messages", body);
        Assert.Equal(HttpStatusCode.Created, sent.StatusCode);
        var msg = (await sent.Content.ReadFromJsonAsync<MessageDto>())!;
        Assert.Equal(DateTimeKind.Utc, msg.CreatedAt.Kind);
        var repeated = await client.PostAsJsonAsync($"/chats/{chat.Id}/messages", body);
        Assert.Equal(HttpStatusCode.OK, repeated.StatusCode);
        Assert.Equal(msg.Id, (await repeated.Content.ReadFromJsonAsync<MessageDto>())!.Id);
        using var peer = Client(host, b.AdminId);
        Assert.Equal(1, (await peer.GetFromJsonAsync<ChatDto>($"/chats/{chat.Id}"))!.UnreadCount);
        Assert.Equal("Через HTTP", (await peer.GetFromJsonAsync<MessagePage>($"/chats/{chat.Id}/messages"))!.Items.Single().Text);
        using var outsider = Client(host, other.AdminId);
        var denied = await outsider.GetAsync($"/chats/{chat.Id}");
        Assert.Equal(HttpStatusCode.NotFound, denied.StatusCode);
        var error = await denied.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("resource_unavailable", error.GetProperty("code").GetString());
        var swagger = await client.GetAsync("/swagger/v1/swagger.json");
        Assert.Equal(HttpStatusCode.OK, swagger.StatusCode);
        var document = await swagger.Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(document.GetProperty("paths").TryGetProperty("/chats/{chatId}/attachments", out _));
    }

    [Fact]
    public async Task Feature_flag_and_session_revocation_have_explicit_http_results()
    {
        await using var db = fixture.Open();
        var a = new Admin { Login = Guid.NewGuid().ToString("N") }; db.Admins.Add(a); await db.SaveChangesAsync();
        using (var disabledHost = await Host(false))
        using (var disabled = Client(disabledHost, a.AdminId))
        {
            var response = await disabled.GetAsync("/chats");
            Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
            Assert.Equal("chat_disabled", (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("code").GetString());
        }
        using var host = await Host(); using var client = Client(host, a.AdminId);
        a.SessionVersion++; await db.SaveChangesAsync();
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/chats")).StatusCode);
    }
}
