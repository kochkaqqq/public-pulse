using System.Text.Json;
using System.Text.Json.Nodes;

namespace Application.AiAssistant;

// Model-facing projections deliberately exclude URLs and presentation evidence.
public sealed record AssistantModelPayload(string Json, IReadOnlyList<AssistantReference> References)
{
    private static object Item(AssistantReference reference, JsonElement data) => new {
        key = $"{reference.EntityType}:{reference.EntityId}", reference.EntityType, reference.EntityId,
        reference.Title, reference.IsArchive, data
    };

    public static AssistantModelPayload Create(object result, int maxCharacters = 20000)
    {
        var candidates = result switch {
            SearchResult search => search.Items.Select(i => i.Reference).ToArray(),
            AssistantEntity entity => new[] { entity.Reference },
            _ => Array.Empty<AssistantReference>()
        };
        object projection = result switch {
            SearchResult search => new { items = search.Items.Select(i => Item(i.Reference, i.Data)), search.Partial, search.Explanation, search.HasMore },
            AssistantEntity entity => Item(entity.Reference, entity.Data),
            IReadOnlyList<WorkerMatch> workers => new { items = workers },
            _ => result
        };
        var root = JsonNode.Parse(AssistantJson.Serialize(projection))!.AsObject();
        root["truncated"] = false;
        string Serialize() => root.ToJsonString(AssistantJson.Options);
        var json = Serialize();
        if (json.Length > maxCharacters)
        {
            root["truncated"] = true;
            // Keep identifiers and dates intact; trim descriptive strings only.
            foreach (var length in new[] { 500, 200, 80 })
            {
                Shorten(root, length);
                json = Serialize();
                if (json.Length <= maxCharacters) break;
            }
            // Drop complete array elements rather than cutting serialized JSON.
            while (json.Length > maxCharacters)
            {
                var arrays = Arrays(root).Where(a => a.Count > 0).ToArray();
                var array = root["items"] is JsonArray items && items.Count > 0 ? items
                    : arrays.OrderByDescending(a => a.ToJsonString(AssistantJson.Options).Length).FirstOrDefault();
                if (array == null) break;
                array.RemoveAt(array.Count - 1);
                json = Serialize();
            }
            if (json.Length > maxCharacters)
            {
                // Detail DTOs can contain arbitrary dictionary keys. Never expose a partial JSON string.
                root["data"] = new JsonObject { ["truncated"] = true };
                json = Serialize();
            }
            if (json.Length > maxCharacters) throw new AssistantModelException("tool_result_too_large");
        }
        var keys = root["items"] is JsonArray included ? included.OfType<JsonObject>().Select(i => i["key"]?.GetValue<string>()).ToHashSet()
            : new HashSet<string?> { root["key"]?.GetValue<string>() };
        return new(json, candidates.Where(r => keys.Contains($"{r.EntityType}:{r.EntityId}")).ToArray());
    }

    private static void Shorten(JsonNode node, int length)
    {
        if (node is JsonObject obj)
            foreach (var property in obj.ToArray())
            {
                if (property.Value is JsonValue value && value.TryGetValue<string>(out var text)
                    && property.Key is not "key" and not "entityType" && text.Length > length)
                    obj[property.Key] = text[..length] + "…";
                else if (property.Value != null) Shorten(property.Value, length);
            }
        else if (node is JsonArray array)
            for (var i = 0; i < array.Count; i++)
            {
                if (array[i] is JsonValue value && value.TryGetValue<string>(out var text) && text.Length > length)
                    array[i] = text[..length] + "…";
                else if (array[i] != null) Shorten(array[i]!, length);
            }
    }

    private static IEnumerable<JsonArray> Arrays(JsonNode node)
    {
        if (node is JsonArray array)
        {
            yield return array;
            foreach (var child in array.Where(n => n != null)) foreach (var nested in Arrays(child!)) yield return nested;
        }
        else if (node is JsonObject obj)
            foreach (var child in obj.Select(p => p.Value).Where(n => n != null)) foreach (var nested in Arrays(child!)) yield return nested;
    }
}
