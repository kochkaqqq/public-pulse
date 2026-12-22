using System.Text;
using Application;
using Application.Interfaces;
using Application.Models.Email;
using Application.Workers.Commands.DeleteWorker;
using FirebaseAdmin;
using Google.Apis.Auth.OAuth2;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Office.DataBase;
using QuestPDF.Infrastructure;
using WebApi.DependencyInjections;
using WebApi.Hubs;
using WebApi.Middlewares;
using WebApi.Services;
using WebApiV2.EndPoints;

var builder = WebApplication.CreateBuilder(args);

builder.Configuration.AddJsonFile("conf.json", optional: true, reloadOnChange: true);
//builder.Configuration.AddEnvironmentVariables("DATABASE_CONNECTION");

var firebaseCredentialsPath = builder.Configuration["Firebase:CredentialsFilePath"]
    ?? "firebase-credentials.json";
if (File.Exists(firebaseCredentialsPath))
{
    var credential = GoogleCredential.FromFile(firebaseCredentialsPath);
    FirebaseApp.Create(new AppOptions
    {
        Credential = credential
    });
}

builder.Services.AddMediatR(cfg => cfg.RegisterServicesFromAssembly(typeof(DeleteWorkerCommand).Assembly));
builder.Services.AddDataBase(builder.Configuration);
builder.Services.AddApplication();

builder.Services.AddSignalR();
builder.Services.AddSingleton<AccountSessionRegistry>();
builder.Services.AddSingleton<IAccountSessionRevoker>(sp => sp.GetRequiredService<AccountSessionRegistry>());
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<IRealtimeNotifier, RealtimeNotifier>();
builder.Services.AddScoped<IWorkerShiftAccess, WorkerShiftAccess>();
builder.Services.AddScoped<Application.Experiences.WorkAssessments.WorkAssessmentService>();
builder.Services.Configure<Application.Chats.ChatOptions>(builder.Configuration.GetSection("Chat"));
builder.Services.AddSingleton<ChatForegroundRegistry>();
builder.Services.AddScoped<Application.Chats.IChatEventPublisher, ChatEventPublisher>();
builder.Services.AddScoped<Application.Chats.IChatFileStore, ChatS3FileStore>();
builder.Services.AddScoped<Application.Chats.ChatFileService>();
builder.Services.AddHostedService<ChatCleanupWorker>();
builder.Services.AddOptions<Application.AiAssistant.AssistantOptions>()
    .Bind(builder.Configuration.GetSection("AiAssistant"))
    .Validate(Application.AiAssistant.AssistantOptions.IsValid, "Invalid AiAssistant configuration; check BaseUrl, ResponsesPath, limits, and required Model/ApiKey when enabled.")
    .ValidateOnStart();
builder.Services.AddScoped<Application.AiAssistant.AssistantExchangeContext>();
builder.Services.AddSingleton<AssistantExchangeFileStore>();
builder.Services.AddHttpClient<Application.AiAssistant.IAiModelClient, OpenAiModelClient>(client => client.Timeout = Timeout.InfiniteTimeSpan)
    .RemoveAllLoggers();
builder.Services.AddHostedService<AssistantWorker>();
builder.Services.AddScoped<WebApi.Models.ChatApiFilter>();

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.CustomSchemaIds(type => type.FullName?.Replace("+", ".") ?? type.Name);
    options.AddSecurityDefinition("Bearer", new Microsoft.OpenApi.Models.OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = Microsoft.OpenApi.Models.SecuritySchemeType.Http,
        Scheme = "Bearer",
        BearerFormat = "JWT",
        In = Microsoft.OpenApi.Models.ParameterLocation.Header,
        Description = "Введите JWT токен (без слова Bearer)"
    });
    options.AddSecurityRequirement(new Microsoft.OpenApi.Models.OpenApiSecurityRequirement
    {
        {
            new Microsoft.OpenApi.Models.OpenApiSecurityScheme
            {
                Reference = new Microsoft.OpenApi.Models.OpenApiReference
                {
                    Type = Microsoft.OpenApi.Models.ReferenceType.SecurityScheme,
                    Id = "Bearer"
                }
            },
            Array.Empty<string>()
        }
    });
});

builder.Services.AddCors(options =>
{
	options.AddPolicy("AllowSpecificPolicy", policy =>
	{
		policy.SetIsOriginAllowed(_ => true)
			.AllowAnyHeader()
			.AllowAnyMethod()
			.AllowCredentials();
	});
});

AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);

QuestPDF.Settings.License = LicenseType.Community;

builder.Services.Configure<Microsoft.AspNetCore.Http.Features.FormOptions>(options =>
{
    options.MultipartBodyLengthLimit = 300L * 1024 * 1024; // 300 MB
});
builder.WebHost.ConfigureKestrel(serverOptions =>
{
    serverOptions.Limits.MaxRequestBodySize = 300L * 1024 * 1024; // 300 MB
});

builder.Services.Configure<S3Setting>(builder.Configuration.GetSection("S3Settings"));
builder.Services.Configure<EmailSettings>(builder.Configuration.GetSection("EmailSettings"));
builder.Services.AddScoped<IS3Service, S3Service>();
builder.Services.AddScoped<ActGeneratorService>();
builder.Services.AddScoped<RequestExcelGeneratorService>();
builder.Services.AddScoped<ITokenService, TokenService>();

var jwtSection = builder.Configuration.GetSection("Jwt");
var jwtSecret = jwtSection["Secret"]!;
var jwtIssuer = jwtSection["Issuer"]!;
var jwtAudience = jwtSection["Audience"]!;

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,
        ValidIssuer = jwtIssuer,
        ValidAudience = jwtAudience,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret))
    };
    options.Events = new JwtBearerEvents
    {
        OnTokenValidated = async context =>
        {
            var db = context.HttpContext.RequestServices.GetRequiredService<IDbContext>();
            if (!await AccountTokenValidation.IsValidAsync(db, context.Principal, context.HttpContext.RequestAborted))
                context.Fail("Учётная запись отключена или сеанс завершён");
        },
        OnMessageReceived = context =>
        {
            var accessToken = context.Request.Query["access_token"];
            var path = context.HttpContext.Request.Path;
            if (!string.IsNullOrEmpty(accessToken) && path.StartsWithSegments("/hubs"))
            {
                context.Token = accessToken;
            }
            return Task.CompletedTask;
        }
    };
});

builder.Services.AddAuthorization();

builder.Services.AddControllers(options => options.Filters.Add<WebApi.Models.AccountExceptionFilter>())
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.ReferenceHandler = System.Text.Json.Serialization.ReferenceHandler.IgnoreCycles;
    });

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var dbContext = scope.ServiceProvider.GetRequiredService<IDbContext>();
    dbContext.Database.Migrate();
    var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
    await DbInitializer.SeedAsync(
        dbContext,
        passwordHasher,
        app.Configuration["BootstrapAdmin:Login"],
        app.Configuration["BootstrapAdmin:Password"]);
}

if (builder.Configuration.GetValue<bool>("Http:HttpsRedirect"))
{
    app.UseHttpsRedirection();
}
app.UseRouting();

app.UseSwagger();
app.UseSwaggerUI();

app.UseCors("AllowSpecificPolicy");

app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/", () => "home page, all works, publish_linux_2 version");

app.UseAppUpdateEndPoints();

app.MapControllers();
app.MapHub<PulseHub>("/hubs/pulse");

app.Run();
