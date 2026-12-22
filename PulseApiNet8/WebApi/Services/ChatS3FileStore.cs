using Amazon.S3;
using Amazon.S3.Model;
using Application.Chats;
using Microsoft.Extensions.Options;

namespace WebApi.Services;

public sealed class ChatS3FileStore : IChatFileStore, IDisposable
{
    private readonly IAmazonS3 client;
    private readonly S3Setting settings;
    public ChatS3FileStore(IOptions<S3Setting> options)
    {
        settings = options.Value;
        client = new AmazonS3Client(settings.AccessKey, settings.AccessSecret,
            new AmazonS3Config { ServiceURL = settings.StorageURL, ForcePathStyle = true });
    }
    public async Task UploadAsync(string key, Stream content, string type, CancellationToken ct)
        => await client.PutObjectAsync(new PutObjectRequest { BucketName = settings.BucketName, Key = key,
            InputStream = content, ContentType = type, AutoCloseStream = false }, ct);
    public async Task<Stream> OpenReadAsync(string key, CancellationToken ct)
    {
        var response = await client.GetObjectAsync(new GetObjectRequest { BucketName = settings.BucketName, Key = key }, ct);
        return response.ResponseStream;
    }
    public async Task DeleteAsync(string key, CancellationToken ct)
        => await client.DeleteObjectAsync(new DeleteObjectRequest { BucketName = settings.BucketName, Key = key }, ct);
    public void Dispose() => client.Dispose();
}
