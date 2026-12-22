using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Application.WorkerDowntimes;

// Applied only to worker shift/downtime request properties, not to global JSON settings.
public sealed class LocalDateTimeConverter : JsonConverter<DateTime>
{
    public override DateTime Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var value = reader.TokenType == JsonTokenType.String ? reader.GetString() : null;
        if (value == null || !DateTime.TryParseExact(value,
                new[] { "yyyy-MM-dd'T'HH:mm:ss", "yyyy-MM-dd'T'HH:mm:ss.FFFFFFF" },
                CultureInfo.InvariantCulture, DateTimeStyles.None, out var result))
            throw new JsonException("Укажите локальное время без Z или смещения часового пояса.");
        return DateTime.SpecifyKind(result, DateTimeKind.Unspecified);
    }

    public override void Write(Utf8JsonWriter writer, DateTime value, JsonSerializerOptions options)
        => writer.WriteStringValue(value.ToString("yyyy-MM-dd'T'HH:mm:ss.FFFFFFF", CultureInfo.InvariantCulture));
}
