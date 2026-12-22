using System.Buffers.Binary;
using System.IO.Compression;
using System.Text;
using Application.Interfaces;
using Domain.Chats;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Logging;

namespace Application.Chats;

public class ChatFileService(IDbContext db, ChatAccessPolicy access, IChatFileStore store, IOptions<ChatOptions> options,
    ILogger<ChatFileService>? logger = null)
{
    public const long MaxFileSize = 20L * 1024 * 1024;

    public async Task<AttachmentDto> UploadAsync(ChatActor actor, Guid chatId, string fileName, string declaredType, Stream input, CancellationToken ct)
    {
        var chat = await access.ReadAsync(chatId, actor, ct);
        ChatAccessPolicy.EnsureWritable(chat);
        if (chat.Kind == ChatKinds.Assistant) throw ChatException.Invalid("ИИ-помощник принимает только текст.");
        // Bounded buffer allows signature/structure validation before the object becomes usable.
        using var content = new MemoryStream();
        var buffer = new byte[81920];
        int read;
        while ((read = await input.ReadAsync(buffer, ct)) > 0)
        {
            if (content.Length + read > MaxFileSize) throw new ChatException(413, "file_too_large", "Файл больше 20 MiB.");
            await content.WriteAsync(buffer.AsMemory(0, read), ct);
        }
        fileName = Path.GetFileName(fileName.Replace('\\', '/'));
        fileName = string.Concat(fileName.Where(c => !char.IsControl(c)));
        if (string.IsNullOrWhiteSpace(fileName) || fileName.Length > 255) throw ChatException.Invalid("Некорректное имя файла.");
        var type = ChatFileValidation.Validate(fileName, declaredType, content.ToArray());
        var attachment = new ChatAttachment { ChatId = chatId, UploadedByAdminId = actor.AdminId,
            OriginalFileName = fileName, ContentType = type, Size = content.Length,
            StorageKey = $"chat-attachments/{Guid.NewGuid():N}",
            ExpiresAt = DateTime.UtcNow.AddHours(Math.Clamp(options.Value.UploadLifetimeHours, 1, 168)) };
        await using (var transaction = await ChatMutation.BeginAsync(db, ct))
        {
            ChatAccessPolicy.EnsureWritable(await access.ReadAsync(chatId, actor, ct));
            db.ChatAttachments.Add(attachment);
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }
        content.Position = 0;
        await store.UploadAsync(attachment.StorageKey, content, type, ct);
        await using (var transaction = await ChatMutation.BeginAsync(db, ct))
        {
            ChatAccessPolicy.EnsureWritable(await access.ReadAsync(chatId, actor, ct));
            if (!await db.ChatAttachments.AnyAsync(f => f.Id == attachment.Id && f.State == AttachmentStates.Uploading && f.ExpiresAt > DateTime.UtcNow, ct))
                throw new ChatException(409, "attachment_unavailable", "Загрузка истекла или отменена.");
            attachment.State = AttachmentStates.Pending;
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }
        return new(attachment.Id, attachment.OriginalFileName, type, attachment.Size, attachment.ExpiresAt);
    }

    public async Task CancelAsync(ChatActor actor, Guid chatId, Guid id, CancellationToken ct)
    {
        await using var transaction = await ChatMutation.BeginAsync(db, ct);
        await access.ReadAsync(chatId, actor, ct);
        var file = await db.ChatAttachments.SingleOrDefaultAsync(f => f.Id == id && f.ChatId == chatId && f.UploadedByAdminId == actor.AdminId, ct);
        if (file == null) throw ChatException.Unavailable();
        if (file.MessageId != null) throw new ChatException(409, "attachment_unavailable", "Вложение уже прикреплено.");
        if (file.State != AttachmentStates.Deleted) { file.State = AttachmentStates.DeletePending; file.DeletedAt = DateTime.UtcNow; }
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
    }

    public async Task<(Stream Stream, string ContentType, string Name)> DownloadAsync(ChatActor actor, Guid chatId, Guid id, CancellationToken ct)
    {
        await access.ReadAsync(chatId, actor, ct);
        var file = await db.ChatAttachments.AsNoTracking().SingleOrDefaultAsync(f => f.Id == id && f.ChatId == chatId
            && f.State == AttachmentStates.Attached && f.MessageId != null
            && db.ChatMessages.Any(m => m.Id == f.MessageId && m.DeletedAt == null), ct) ?? throw ChatException.Unavailable();
        var stream = await store.OpenReadAsync(file.StorageKey, ct);
        try
        {
            // Do not issue bytes based only on a check made before a slow storage request.
            await access.ReadAsync(chatId, actor, ct);
            if (!await db.ChatAttachments.AnyAsync(f => f.Id == id && f.State == AttachmentStates.Attached, ct)) throw ChatException.Unavailable();
            return (stream, file.ContentType, file.OriginalFileName);
        }
        catch { await stream.DisposeAsync(); throw; }
    }

    public async Task<int> CleanupAsync(CancellationToken ct)
    {
        List<ChatAttachment> files;
        await using (var transaction = await ChatMutation.BeginAsync(db, ct))
        {
            var now = DateTime.UtcNow;
            files = await db.ChatAttachments.Where(f => f.State == AttachmentStates.DeletePending
                || ((f.State == AttachmentStates.Pending || f.State == AttachmentStates.Uploading) && f.ExpiresAt < now))
                .OrderBy(f => f.CreatedAt).Take(100).ToListAsync(ct);
            foreach (var file in files) { file.State = AttachmentStates.DeletePending; file.DeletedAt ??= now; }
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }
        foreach (var file in files)
        {
            try
            {
                await store.DeleteAsync(file.StorageKey, ct);
                file.State = AttachmentStates.Deleted;
                await db.SaveChangesAsync(ct);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
            catch (Exception e)
            {
                file.State = AttachmentStates.DeletePending;
                logger?.LogWarning("Chat file deletion failed for {AttachmentId}: {Code}", file.Id, e.GetType().Name);
            }
        }
        return files.Count;
    }
}

public static class ChatFileValidation
{
    private static readonly Dictionary<string, string> Types = new(StringComparer.OrdinalIgnoreCase) {
        [".jpg"] = "image/jpeg", [".jpeg"] = "image/jpeg", [".png"] = "image/png", [".webp"] = "image/webp", [".heic"] = "image/heic",
        [".pdf"] = "application/pdf", [".doc"] = "application/msword", [".xls"] = "application/vnd.ms-excel", [".ppt"] = "application/vnd.ms-powerpoint",
        [".docx"] = "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        [".xlsx"] = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        [".pptx"] = "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        [".txt"] = "text/plain", [".csv"] = "text/csv"
    };

    public static string Validate(string name, string declaredType, byte[] bytes)
    {
        var ext = Path.GetExtension(name).ToLowerInvariant();
        if (!Types.TryGetValue(ext, out var expected) || bytes.Length == 0) throw Rejected();
        var declared = declaredType.Split(';')[0].Trim().ToLowerInvariant();
        if (declared != expected && declared != "application/octet-stream" && !(ext == ".csv" && declared == "text/plain")) throw Rejected();
        var valid = ext switch {
            ".jpg" or ".jpeg" => bytes.AsSpan().StartsWith(new byte[] { 255, 216, 255 }),
            ".png" => bytes.AsSpan().StartsWith(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }),
            ".pdf" => bytes.AsSpan().StartsWith("%PDF-"u8),
            ".webp" => bytes.Length >= 12 && bytes.AsSpan(0, 4).SequenceEqual("RIFF"u8) && bytes.AsSpan(8, 4).SequenceEqual("WEBP"u8),
            ".heic" => Heic(bytes),
            ".docx" or ".xlsx" or ".pptx" => OpenXml(ext, bytes),
            ".doc" or ".xls" or ".ppt" => Compound(ext, bytes),
            ".txt" or ".csv" => Text(bytes),
            _ => false
        };
        if (!valid) throw Rejected();
        return expected;
    }

    private static ChatException Rejected() => new(415, "file_type_not_allowed", "Формат файла не разрешён или содержимое повреждено.");
    private static bool Text(byte[] bytes)
    {
        try { return !new UTF8Encoding(false, true).GetString(bytes).Contains('\0'); }
        catch (DecoderFallbackException) { return false; }
    }
    private static bool Heic(byte[] bytes)
    {
        if (bytes.Length < 16 || !bytes.AsSpan(4, 4).SequenceEqual("ftyp"u8)) return false;
        var size = BinaryPrimitives.ReadUInt32BigEndian(bytes.AsSpan(0, 4));
        if (size < 16 || size > bytes.Length) return false;
        for (var i = 8; i + 4 <= size; i += 4)
            if (i != 12 && Encoding.ASCII.GetString(bytes, i, 4) is "heic" or "heix" or "hevc" or "hevx") return true;
        return false;
    }
    private static bool OpenXml(string ext, byte[] bytes)
    {
        try
        {
            using var zip = new ZipArchive(new MemoryStream(bytes), ZipArchiveMode.Read);
            if (zip.Entries.Count > 10000 || zip.Entries.Sum(e => (double)e.Length) > 200 * 1024 * 1024) return false;
            var document = ext switch { ".docx" => "word/document.xml", ".xlsx" => "xl/workbook.xml", _ => "ppt/presentation.xml" };
            return zip.GetEntry("[Content_Types].xml") != null && zip.GetEntry(document) != null
                && !zip.Entries.Any(e => e.FullName.EndsWith("vbaProject.bin", StringComparison.OrdinalIgnoreCase));
        }
        catch (Exception e) when (e is InvalidDataException or IOException or ArgumentException) { return false; }
    }
    private static bool Compound(string ext, byte[] bytes)
    {
        if (bytes.Length < 512 || !bytes.AsSpan().StartsWith(new byte[] { 208, 207, 17, 224, 161, 177, 26, 225 })) return false;
        var shift = BinaryPrimitives.ReadUInt16LittleEndian(bytes.AsSpan(30, 2));
        if (shift is not (9 or 12)) return false;
        var size = 1 << shift;
        var dir = BinaryPrimitives.ReadInt32LittleEndian(bytes.AsSpan(48, 4));
        var seen = new HashSet<int>();
        while (dir >= 0 && seen.Add(dir))
        {
            var offset = ((long)dir + 1) * size;
            if (offset + size > bytes.Length) return false;
            for (var i = (int)offset; i < offset + size; i += 128)
            {
                var length = BinaryPrimitives.ReadUInt16LittleEndian(bytes.AsSpan(i + 64, 2));
                if (length is < 2 or > 64 || bytes[i + 66] != 2) continue;
                var stream = Encoding.Unicode.GetString(bytes, i, length - 2);
                if ((ext == ".doc" && stream == "WordDocument") || (ext == ".xls" && stream is "Workbook" or "Book")
                    || (ext == ".ppt" && stream == "PowerPoint Document")) return true;
            }
            var fatIndex = dir / (size / 4);
            if (fatIndex >= 109) return false; // Directory chains outside header DIFAT are not accepted.
            var fatSector = BinaryPrimitives.ReadInt32LittleEndian(bytes.AsSpan(76 + fatIndex * 4, 4));
            var fatOffset = ((long)fatSector + 1) * size + (dir % (size / 4)) * 4;
            if (fatSector < 0 || fatOffset + 4 > bytes.Length) return false;
            dir = BinaryPrimitives.ReadInt32LittleEndian(bytes.AsSpan((int)fatOffset, 4));
        }
        return false;
    }
}
