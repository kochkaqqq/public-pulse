using System.Text.Json;
using Application.AiAssistant;
using Xunit;

namespace PulseApi.AiAssistant.Tests;

public sealed class PayloadPolicyTests
{
    private static AssistantReference Reference(int id) => new("experience", id, "Выезд " + id, false, id, "/secret-url", "private-evidence");

    [Fact]
    public void Model_projection_separates_report_id_and_work_and_excludes_presentation_fields()
    {
        var hit = new AssistantSearchHit(Reference(10), AssistantJson.Element(new { report = new { reportId = 456, doneWork = "123" } }));
        var result = AssistantModelPayload.Create(new SearchResult([hit], false, null, false));
        using var json = JsonDocument.Parse(result.Json);
        var item = Assert.Single(json.RootElement.GetProperty("items").EnumerateArray());
        Assert.Equal("experience:10", item.GetProperty("key").GetString());
        var report = item.GetProperty("data").GetProperty("report");
        Assert.Equal(456, report.GetProperty("reportId").GetInt32()); Assert.Equal("123", report.GetProperty("doneWork").GetString());
        Assert.DoesNotContain("private-evidence", result.Json); Assert.DoesNotContain("secret-url", result.Json);
        Assert.Single(result.References);
        var details = AssistantModelPayload.Create(new AssistantEntity(Reference(10), hit.Data));
        Assert.DoesNotContain("secret-url", details.Json); Assert.DoesNotContain("private-evidence", details.Json);
    }

    [Fact]
    public void Truncation_preserves_json_and_returns_only_references_to_visible_items()
    {
        var hits = Enumerable.Range(1, 20).Select(id => new AssistantSearchHit(Reference(id),
            AssistantJson.Element(new { date = "2026-12-01", text = new string('я', 3000), workers = Enumerable.Range(1, 30).Select(n => new { id = n, name = new string('z', 100) }) }))).ToArray();
        var bounded = AssistantModelPayload.Create(new SearchResult(hits, false, null, true), 2500);
        Assert.True(bounded.Json.Length <= 2500); Assert.DoesNotContain("preview", bounded.Json);
        using var json = JsonDocument.Parse(bounded.Json);
        Assert.True(json.RootElement.GetProperty("truncated").GetBoolean());
        var visible = json.RootElement.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("entityId").GetInt32()).ToArray();
        Assert.True(visible.Length < 20);
        Assert.Equal(visible, bounded.References.Select(r => r.EntityId));
    }

    [Fact]
    public void Detail_truncation_keeps_identifiers_and_structure()
    {
        var bounded = AssistantModelPayload.Create(new AssistantEntity(Reference(10), AssistantJson.Element(new {
            report = new { reportId = 456, doneWork = new string('я', 50000) },
            workers = Enumerable.Range(1, 100).Select(id => new { id, name = new string('a', 100) })
        })), 3000);
        using var json = JsonDocument.Parse(bounded.Json);
        Assert.True(json.RootElement.GetProperty("truncated").GetBoolean());
        Assert.Equal(456, json.RootElement.GetProperty("data").GetProperty("report").GetProperty("reportId").GetInt32());
        Assert.Single(bounded.References);
    }

    [Theory]
    [InlineData("Ответ\nИсторические ссылки (для уточнений, перепроверь через инструменты): []")]
    [InlineData("Ответ historical_references: []")]
    [InlineData("Ответ ```json\n[{\"number\":1,\"entityType\":\"experience\",\"entityId\":10}]\n```")]
    [InlineData("Ответ [{\"entityId\":10,\"number\":1,\"entityType\":\"experience\"}]")]
    public void Service_context_cannot_be_published(string text) => Assert.NotNull(AssistantAnswerPolicy.Rejection(text));

    [Fact]
    public void Legacy_tail_is_removed_only_from_the_model_history_copy()
    {
        const string stored = "Ответ [1]\nИсторические ссылки (для уточнений, перепроверь через инструменты): []";
        Assert.Equal("Ответ [1]", AssistantAnswerPolicy.CleanHistory(stored));
        Assert.Null(AssistantAnswerPolicy.Rejection("Найден выезд [1]."));
    }
}
