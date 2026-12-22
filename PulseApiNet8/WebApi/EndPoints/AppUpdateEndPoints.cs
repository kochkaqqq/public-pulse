using Microsoft.AspNetCore.Mvc;
using WebApi.Models;

namespace WebApiV2.EndPoints
{
    public static class AppUpdateEndPoints
    {
        public static void UseAppUpdateEndPoints(this WebApplication app)
        {
            app.MapGet("/api/app-update/check", (IConfiguration configuration, IWebHostEnvironment env) =>
            {
                var settings = configuration.GetSection("AppUpdate").Get<AppUpdateSettings>() ?? new AppUpdateSettings();

                var basePath = Path.IsPathRooted(settings.ApkStoragePath)
                    ? settings.ApkStoragePath
                    : Path.Combine(env.ContentRootPath, settings.ApkStoragePath);

                var apkPath = Path.Combine(basePath, settings.ApkFileName);
                var fileInfo = new FileInfo(apkPath);

                var result = new AppUpdateCheckResult
                {
                    LatestVersion = string.IsNullOrWhiteSpace(settings.LatestVersion) ? "1.0.0" : settings.LatestVersion,
                    VersionCode = settings.VersionCode,
                    MinSupportedVersion = string.IsNullOrWhiteSpace(settings.MinSupportedVersion) ? "1.0.0" : settings.MinSupportedVersion,
                    ReleaseNotes = settings.ReleaseNotes ?? string.Empty,
                    DownloadUrl = "/api/app-update/download",
                    HasApkFile = fileInfo.Exists,
                    FileSizeBytes = fileInfo.Exists ? fileInfo.Length : 0
                };

                return Results.Ok(result);
            })
            .WithName("CheckAppUpdate")
            .WithTags("AppUpdate")
            .AllowAnonymous();

            app.MapGet("/api/app-update/download", (IConfiguration configuration, IWebHostEnvironment env, ILogger<Program> logger) =>
            {
                var settings = configuration.GetSection("AppUpdate").Get<AppUpdateSettings>() ?? new AppUpdateSettings();

                var basePath = Path.IsPathRooted(settings.ApkStoragePath)
                    ? settings.ApkStoragePath
                    : Path.Combine(env.ContentRootPath, settings.ApkStoragePath);

                var apkPath = Path.Combine(basePath, settings.ApkFileName);

                if (!File.Exists(apkPath))
                {
                    logger.LogWarning("APK update file not found at path: {ApkPath}", apkPath);
                    return Results.NotFound(new
                    {
                        Error = $"Файл обновления '{settings.ApkFileName}' не найден на сервере.",
                        Path = settings.ApkStoragePath
                    });
                }

                return Results.File(
                    apkPath,
                    contentType: "application/vnd.android.package-archive",
                    fileDownloadName: settings.ApkFileName,
                    enableRangeProcessing: true
                );
            })
            .WithName("DownloadAppUpdate")
            .WithTags("AppUpdate")
            .AllowAnonymous();
        }
    }
}
