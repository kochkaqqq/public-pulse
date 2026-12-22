using System.Text.Json;
using System.Text.RegularExpressions;

namespace Application.AiAssistant;

public static class AssistantAnswerPolicy
{
    private const string LegacyMarker = "Исторические ссылки";

    public static string CleanHistory(string text)
    {
        var start = text.IndexOf(LegacyMarker, StringComparison.OrdinalIgnoreCase);
        return start < 0 ? text : text[..start].TrimEnd();
    }

    public static string? Rejection(string text)
    {
        if (string.IsNullOrWhiteSpace(text)) return "Текст ответа не должен быть пустым.";
        if (Regex.IsMatch(text, @"(?i)(https?://|www\.|\]\s*\(|/chats/|javascript:|data:)", RegexOptions.CultureInvariant))
            return "Не пиши URL: передай ссылки только в references.";
        if (text.Contains(LegacyMarker, StringComparison.OrdinalIgnoreCase)
            || text.Contains("historical_references", StringComparison.OrdinalIgnoreCase) || ContainsHistoricalCard(text))
            return "Удали служебный контекст и JSON исторических карточек; оставь только ответ пользователю.";
        return null;
    }

    private static bool ContainsHistoricalCard(string text)
    {
        // Parse balanced object candidates, including objects inside arrays/code fences.
        for (var i = 0; i < text.Length; i++)
        {
            if (text[i] != '{') continue;
            try
            {
                var bytes = System.Text.Encoding.UTF8.GetBytes(text[i..]);
                var reader = new Utf8JsonReader(bytes);
                using var doc = JsonDocument.ParseValue(ref reader);
                var names = doc.RootElement.EnumerateObject().Select(p => p.Name).ToHashSet(StringComparer.OrdinalIgnoreCase);
                if (names.Contains("number") && names.Contains("entityType") && names.Contains("entityId")) return true;
            }
            catch (JsonException) { }
        }
        return false;
    }
}
