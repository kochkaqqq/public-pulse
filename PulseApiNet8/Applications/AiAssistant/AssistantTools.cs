using System.Globalization;
using System.Text.Json;
using Application.AiAssistant.Queries;
using Application.Chats;
using MediatR;

namespace Application.AiAssistant;

public static class AssistantTools
{
    private static object Type(string type, bool nullable = false, string description = "")
        => new { type = nullable ? (object)new[] { type, "null" } : type, description };
    private static object Integer(bool nullable, int minimum, int maximum, string description)
        => new { type = nullable ? (object)new[] { "integer", "null" } : "integer", minimum, maximum, description };
    private static object Id(string entity) => Integer(true, 1, int.MaxValue, $"ID {entity} из результата инструмента, либо null, если фильтра нет. 0 недопустим.");
    private static object DateField(string description) => Type("string", true, description + " Формат yyyy-MM-dd; null, если границы нет.");
    private static ModelTool Tool(string name, string description, Dictionary<string, object> properties)
        => new(name, description, AssistantJson.Element(new { type = "object", properties,
            required = properties.Keys.ToArray(), additionalProperties = false }));

    public static readonly IReadOnlyList<ModelTool> All = [
        Tool("search_clients", "Поиск клиентов и объектов по названию/адресу, включая архив. Проверяй неоднозначные названия.", new() { ["text"] = Type("string") }),
        Tool("find_workers", "Поиск сотрудников по фамилии. Попробуй именительный падеж; при нескольких людях не угадывай.", new() { ["text"] = Type("string") }),
        Tool("search_requests", "Поиск заявок, включая архив. Клиент и даты — точные ограничения.", new() {
            ["text"] = Type("string"), ["clientId"] = Id("клиента"), ["from"] = DateField("Начало периода включительно."), ["to"] = DateField("Конец периода включительно."),
            ["status"] = new { type = new[] { "integer", "null" }, @enum = new int?[] { null, 0, 1, 2, 3 }, description = "null — любой статус; 0 — не указан, 1 — завершена, 2 — отложена, 3 — в работе. Не ставь 0 без запроса пользователя." }, ["requestType"] = new { type = new[] { "integer", "null" }, @enum = new int?[] { null, 0, 1, 2 }, description = "null — любой тип; 0 — сервис, 1 — гарантия, 2 — производство." } }),
        Tool("search_experiences", "Поиск выездов, включая архив. text — только работы/материалы; если вопрос только о дате, text=пустая строка. Даты/имена/клиента не дублируй в text. Все workerIds обязательны при точном поиске. monthsAgo задаёт окно ±30 дней; widenDate расширяет его до ±60 при отсутствии результатов. allowPartial ослабляет условия, сохраняя клиента/заявку; сначала вызывай false.", new() {
            ["text"] = Type("string"), ["clientId"] = Id("клиента"), ["requestId"] = Id("заявки"),
            ["workerIds"] = new { type = "array", items = new { type = "integer", minimum = 1 }, maxItems = 10, description = "ID сотрудников из find_workers; [] если фильтра по сотрудникам нет." },
            ["from"] = DateField("Начало периода включительно."), ["to"] = DateField("Конец периода включительно."), ["monthsAgo"] = Integer(true, 0, 120, "Только для примерно N месяцев назад. Если заданы from/to, обязательно null. 0 означает текущий месяц, а не отсутствие фильтра."),
            ["widenDate"] = Type("boolean"), ["allowPartial"] = Type("boolean") }),
        Tool("get_entity_details", "Получить разрешённые подробности client, request или experience. Выезд включает отчёт, участие, простои, оценку, чек-лист и дополнительные работы.",
            new() { ["entityType"] = new { type = "string", @enum = new[] { "client", "request", "experience" } }, ["id"] = Integer(false, 1, int.MaxValue, "Положительный ID найденной записи.") }),
        Tool("submit_answer", "Завершить ответ. references — только ключи entityType:id из результатов инструментов этого запроса. В text используй [1], [2] в порядке references, без URL. Для уточнения или отсутствия результатов references может быть пустым.",
            new() { ["text"] = Type("string"), ["references"] = new { type = "array", items = new { type = "string" }, maxItems = 10 } })
    ];

    public static AssistantModelException Invalid(string field, string correction)
        => new("invalid_tool_arguments", details: new(Parameter: field), correction: correction);

    public static JsonElement Validate(ModelCall call)
    {
        var tool = All.SingleOrDefault(t => t.Name == call.Name)
            ?? throw new AssistantModelException("unknown_tool", correction: "Используй только инструменты из текущего списка tools.");
        string? field = null;
        try
        {
            using var doc = JsonDocument.Parse(call.Arguments);
            var args = doc.RootElement;
            if (args.ValueKind != JsonValueKind.Object) throw Invalid("arguments", "Аргументы должны быть JSON-объектом.");
            var props = tool.Parameters.GetProperty("properties");
            var names = args.EnumerateObject().Select(p => p.Name).ToArray();
            if (names.Distinct().Count() != names.Length) throw Invalid("arguments", "Имена аргументов не должны повторяться.");
            if (names.Any(n => !props.TryGetProperty(n, out _))) throw Invalid("arguments", "Удали аргументы, которых нет в схеме инструмента.");
            var issues = new List<(string Field, string Message)>();
            foreach (var property in props.EnumerateObject())
            {
                field = property.Name;
                if (!args.TryGetProperty(field, out var value))
                { issues.Add((field, $"{field}: обязательное поле. Для отсутствующего необязательного фильтра передай null, для workerIds — [].")); continue; }
                var schema = property.Value; var types = schema.GetProperty("type");
                var kind = value.ValueKind switch { JsonValueKind.String => "string", JsonValueKind.Number => "integer",
                    JsonValueKind.Array => "array", JsonValueKind.True or JsonValueKind.False => "boolean", JsonValueKind.Null => "null", _ => "invalid" };
                if (!(types.ValueKind == JsonValueKind.Array ? types.EnumerateArray().Any(t => t.GetString() == kind) : types.GetString() == kind))
                { issues.Add((field, $"{field}: неверный тип; используй тип из схемы и null для отсутствующего фильтра.")); continue; }
                if (kind == "integer")
                {
                    if (!value.TryGetInt32(out var number)) { issues.Add((field, $"{field}: требуется целое число.")); continue; }
                    if (schema.TryGetProperty("minimum", out var min) && number < min.GetInt32()
                        || schema.TryGetProperty("maximum", out var max) && number > max.GetInt32())
                        issues.Add((field, $"{field}: значение вне диапазона. ID должен быть >= 1, отсутствие ID — null; monthsAgo допускает 0..120."));
                }
                if (kind == "string" && value.GetString()!.Length > (call.Name == "submit_answer" ? 16000 : 500))
                    issues.Add((field, $"{field}: строка слишком длинная."));
                if (schema.TryGetProperty("enum", out var values) && !values.EnumerateArray().Any(v => v.GetRawText() == value.GetRawText()))
                    issues.Add((field, $"{field}: используй одно из значений enum в схеме; null означает отсутствие фильтра."));
                if (kind == "array")
                {
                    if (value.GetArrayLength() > 10) issues.Add((field, $"{field}: не более 10 элементов."));
                    foreach (var item in value.EnumerateArray())
                        if (field == "workerIds" ? item.ValueKind != JsonValueKind.Number || !item.TryGetInt32(out var id) || id <= 0
                            : item.ValueKind != JsonValueKind.String || item.GetString()!.Length > 80)
                            issues.Add((field, $"{field}: workerIds содержит только положительные ID; references — строки ключей entityType:id."));
                }
            }
            if ((call.Name is "search_experiences" or "search_requests")
                && !issues.Any(i => i.Field is "from" or "to" or "monthsAgo" or "widenDate"))
            {
                var from = Date(args, "from"); var to = Date(args, "to");
                if (from > to) issues.Add(("from", "from: начало периода не может быть позже to."));
                if (call.Name == "search_experiences")
                {
                    var months = Number(args, "monthsAgo");
                    if (months.HasValue && (from.HasValue || to.HasValue))
                        issues.Add(("monthsAgo", "monthsAgo: при точных from/to передай null. 0 — текущий месяц, а не отсутствие фильтра."));
                    if (args.GetProperty("widenDate").GetBoolean() && !months.HasValue)
                        issues.Add(("widenDate", "widenDate: разрешено только вместе с monthsAgo; для точной даты передай false."));
                }
            }
            if (issues.Count > 0) throw Invalid(issues[0].Field, string.Join(" ", issues.Select(i => i.Message).Distinct()));
            return args.Clone();
        }
        catch (Exception e) when (e is JsonException or InvalidOperationException or KeyNotFoundException or FormatException)
        { throw Invalid(field ?? "arguments", $"{field ?? "arguments"}: неверный JSON или тип значения. Исправь аргументы по схеме инструмента."); }
    }

    public static int? Number(JsonElement a, string name) => a.GetProperty(name).ValueKind == JsonValueKind.Null ? null : a.GetProperty(name).GetInt32();
    public static DateTime? Date(JsonElement a, string name)
    {
        if (a.GetProperty(name).ValueKind == JsonValueKind.Null) return null;
        if (!DateTime.TryParseExact(a.GetProperty(name).GetString(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date))
            throw Invalid(name, $"{name}: дата должна иметь формат yyyy-MM-dd и существовать в календаре.");
        return date;
    }

    public static async Task<object> ExecuteAsync(ISender sender, ChatActor actor, ModelCall call, JsonElement a, int limit, CancellationToken ct)
        => call.Name switch {
            "search_clients" => await sender.Send(new SearchClientsQuery(actor, a.GetProperty("text").GetString()!, limit), ct),
            "find_workers" => await sender.Send(new FindWorkersQuery(actor, a.GetProperty("text").GetString()!, limit), ct),
            "search_requests" => await sender.Send(new SearchRequestsQuery(actor, a.GetProperty("text").GetString()!, Number(a,"clientId"), Date(a,"from"), Date(a,"to"), Number(a,"status"), Number(a,"requestType"), limit), ct),
            "search_experiences" => await sender.Send(new SearchExperiencesQuery(actor, a.GetProperty("text").GetString()!, Number(a,"clientId"), Number(a,"requestId"),
                a.GetProperty("workerIds").EnumerateArray().Select(x => x.GetInt32()).ToArray(), Date(a,"from"), Date(a,"to"), a.GetProperty("allowPartial").GetBoolean(),
                Number(a,"monthsAgo"), a.GetProperty("widenDate").GetBoolean(), limit), ct),
            "get_entity_details" => await sender.Send(new GetAssistantEntityQuery(actor, a.GetProperty("entityType").GetString()!, a.GetProperty("id").GetInt32()), ct),
            _ => throw new AssistantModelException("unknown_tool")
        };
}
