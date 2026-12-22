using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Application.AiAssistant;

// Conservative guard for an explicit single-day question. Other formulations remain model-driven.
public sealed record AssistantSearchIntent(string? Entity, string? ExactDay, bool FreshDateOnly)
{
    private static readonly string[] Months = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
    public static AssistantSearchIntent From(string question)
    {
        var entity = Regex.IsMatch(question, @"\bвыезд[а-яё]*\b", RegexOptions.IgnoreCase) ? "experience" : null;
        if (entity == null || Regex.IsMatch(question, @"\b(с|по|до|после|между|раньше|позже|около|примерно|период|к)\b", RegexOptions.IgnoreCase))
            return new(entity, null, false);
        var dates = new List<(DateTime Date, string Text)>();
        foreach (Match match in Regex.Matches(question, @"\b(?<day>[0-9]{1,2})\s+(?<month>января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)\s+(?<year>[0-9]{4})\b", RegexOptions.IgnoreCase))
        {
            try { dates.Add((new(int.Parse(match.Groups["year"].Value), Array.IndexOf(Months, match.Groups["month"].Value.ToLowerInvariant()) + 1, int.Parse(match.Groups["day"].Value)), match.Value)); }
            catch (ArgumentOutOfRangeException) { return new(entity, null, false); }
        }
        foreach (Match match in Regex.Matches(question, @"\b[0-9]{4}-[0-9]{2}-[0-9]{2}\b"))
            if (DateTime.TryParseExact(match.Value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date)) dates.Add((date, match.Value));
        if (dates.Count != 1) return new(entity, null, false);
        var rest = question.Replace(dates[0].Text, " ", StringComparison.OrdinalIgnoreCase);
        rest = Regex.Replace(rest, @"\b(напиши|покажи|найди|перечисли|пожалуйста|какие|какой|которые|все|всех|выезд[а-яё]*|у|были|был|было|на|за|в|года|год|г)\b", " ", RegexOptions.IgnoreCase);
        var dateOnly = !Regex.IsMatch(rest, @"[\p{L}\p{N}]");
        return new(entity, dates[0].Date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), dateOnly);
    }

    public void Validate(string tool, JsonElement args)
    {
        if (Entity != "experience" || ExactDay == null || tool != "search_experiences") return;
        if (args.GetProperty("from").GetString() != ExactDay || args.GetProperty("to").GetString() != ExactDay
            || AssistantTools.Number(args, "monthsAgo") != null || args.GetProperty("widenDate").GetBoolean() || args.GetProperty("allowPartial").GetBoolean())
            throw AssistantTools.Invalid("from/to", $"В последнем вопросе явно указан день {ExactDay}: from и to должны быть {ExactDay}, monthsAgo=null, widenDate=false, allowPartial=false. Не подменяй его датой из истории.");
        if (FreshDateOnly && (AssistantTools.Number(args, "clientId") != null || AssistantTools.Number(args, "requestId") != null
            || args.GetProperty("workerIds").GetArrayLength() != 0 || args.GetProperty("text").GetString() != ""))
            throw AssistantTools.Invalid("filters", "Это новый самостоятельный вопрос только о дате: clientId=null, requestId=null, workerIds=[], text=пустая строка. Не добавляй ограничения из старых вопросов.");
    }
}
