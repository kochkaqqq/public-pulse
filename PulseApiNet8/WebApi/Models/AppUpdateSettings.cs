namespace WebApi.Models
{
    public class AppUpdateSettings
    {
        public string LatestVersion { get; set; } = "1.0.0";
        public int VersionCode { get; set; } = 1;
        public string MinSupportedVersion { get; set; } = "1.0.0";
        public string ReleaseNotes { get; set; } = string.Empty;
        public string ApkFileName { get; set; } = "PulseMobile.apk";
        public string ApkStoragePath { get; set; } = "AppReleases";
    }

    public class AppUpdateCheckResult
    {
        public string LatestVersion { get; set; } = string.Empty;
        public int VersionCode { get; set; }
        public string MinSupportedVersion { get; set; } = string.Empty;
        public string ReleaseNotes { get; set; } = string.Empty;
        public string DownloadUrl { get; set; } = string.Empty;
        public bool HasApkFile { get; set; }
        public long FileSizeBytes { get; set; }
    }
}
