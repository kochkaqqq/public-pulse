namespace WebApi.Services
{
    public class S3Setting
    {
        public string StorageURL { get; set; } = null!;
        public string AccessKey { get; set; } = null!;
        public string AccessSecret { get; set; } = null!;
        public string BucketName { get; set; } = null!;
    }
}
