namespace WebApi.Services
{
    public interface IS3Service
    {
        Task<string> UploadFileAsync(Stream fileStream, string fileName);
        Task<string> GeneratePresignedDownloadUrl(string s3Key);
        Task DeleteFileAsync(string s3Key);
        Task<byte[]> DownloadFileAsync(string s3Key);
    }
}
