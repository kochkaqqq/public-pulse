using Amazon.S3;
using Amazon.S3.Model;
using Microsoft.Extensions.Options;

namespace WebApi.Services
{
    public class S3Service : IS3Service
    {
        private readonly S3Setting _settings;
        private readonly IAmazonS3 _client;

        public S3Service(IOptions<S3Setting> options)
        {
            _settings = options.Value;

            var s3Config = new AmazonS3Config
            {
                ServiceURL = _settings.StorageURL,
                ForcePathStyle = true
            };

            _client = new AmazonS3Client(_settings.AccessKey, _settings.AccessSecret, s3Config);
        }

        public async Task<string> UploadFileAsync(Stream fileStream, string fileName)
        {
            var ext = Path.GetExtension(fileName);
            var nameWithoutExt = Path.GetFileNameWithoutExtension(fileName);
            var s3Key = $"{nameWithoutExt}___{Guid.NewGuid()}{ext}";

            var request = new PutObjectRequest
            {
                BucketName = _settings.BucketName,
                Key = s3Key,
                InputStream = fileStream,
            };

            await _client.PutObjectAsync(request);
            return s3Key;
        }

        public async Task<string> GeneratePresignedDownloadUrl(string s3Key)
        {
            var request = new GetPreSignedUrlRequest
            {
                BucketName = _settings.BucketName,
                Key = s3Key,
                Verb = HttpVerb.GET,
                Expires = DateTime.UtcNow.AddHours(1)
            };

            var downloadUrl = await _client.GetPreSignedURLAsync(request);
            return downloadUrl;
        }

        public async Task DeleteFileAsync(string s3Key)
        {
            await _client.DeleteObjectAsync(_settings.BucketName, s3Key);
        }

        public async Task<byte[]> DownloadFileAsync(string s3Key)
        {
            using var response = await _client.GetObjectAsync(_settings.BucketName, s3Key);
            using var ms = new MemoryStream();
            await response.ResponseStream.CopyToAsync(ms);
            return ms.ToArray();
        }
    }
}
