using Application.AiAssistant;
using Xunit;

namespace PulseApi.AiAssistant.Tests;

public sealed class SearchContractTests
{
    public static object Search(int? clientId = null, int? requestId = null, int? monthsAgo = null,
        string? from = "2025-11-12", string? to = "2025-11-12", int[]? workerIds = null)
        => new { text = "", clientId, requestId, workerIds = workerIds ?? [], from, to, monthsAgo, widenDate = false, allowPartial = false };
    private static ModelCall Call(object args) => new("test", "search_experiences", AssistantJson.Serialize(args));

    [Fact]
    public void Zero_ids_receive_actionable_corrections_instead_of_becoming_missing_filters()
    {
        var error = Assert.Throws<AssistantModelException>(() => AssistantTools.Validate(Call(Search(clientId: 0, requestId: 0, monthsAgo: 0))));
        Assert.Equal("invalid_tool_arguments", error.Code); Assert.Equal("clientId", error.Details!.Parameter);
        Assert.Contains("clientId", error.Correction); Assert.Contains("requestId", error.Correction); Assert.Contains("null", error.Correction);
        Assert.Contains("monthsAgo", error.Correction);
        var schema = AssistantTools.All.Single(t => t.Name == "search_experiences").Parameters.GetProperty("properties");
        Assert.Equal(1, schema.GetProperty("clientId").GetProperty("minimum").GetInt32());
    }

    [Fact]
    public void Null_filters_are_valid_but_current_month_cannot_be_combined_with_exact_dates()
    {
        var emptyFilters = AssistantTools.Validate(Call(Search())); Assert.Null(AssistantTools.Number(emptyFilters, "clientId"));
        var currentMonth = AssistantTools.Validate(Call(Search(monthsAgo: 0, from: null, to: null)));
        Assert.Equal(0, AssistantTools.Number(currentMonth, "monthsAgo"));
        var conflict = Assert.Throws<AssistantModelException>(() => AssistantTools.Validate(Call(Search(monthsAgo: 0))));
        Assert.Equal("monthsAgo", conflict.Details!.Parameter); Assert.Contains("null", conflict.Correction);
    }

    [Theory]
    [InlineData("2025-02-30", "2025-03-01", "from")]
    [InlineData("12 ноября 2025", "2025-11-12", "from")]
    [InlineData("2025-11-12", "2025-11-02", "from")]
    public void Invalid_dates_identify_the_field(string from, string to, string field)
    {
        var error = Assert.Throws<AssistantModelException>(() => AssistantTools.Validate(Call(Search(from: from, to: to))));
        Assert.Equal(field, error.Details!.Parameter); Assert.Contains(field, error.Correction);
    }

    [Theory]
    [InlineData(null, null)]
    [InlineData(0, 0)]
    [InlineData(1, 2)]
    public void Request_enums_distinguish_null_from_real_zero_values(int? status, int? requestType)
    {
        var args = AssistantTools.Validate(new("test", "search_requests", AssistantJson.Serialize(new { text = "", clientId = (int?)null, from = (string?)null, to = (string?)null, status, requestType })));
        Assert.Equal(status, AssistantTools.Number(args, "status")); Assert.Equal(requestType, AssistantTools.Number(args, "requestType"));
    }

    [Theory]
    [InlineData("напиши какие были выезды 12 ноября 2025 года", "2025-11-12", true)]
    [InlineData("какие выезды у были 2 ноября 2025 года?", "2025-11-02", true)]
    [InlineData("Найди выезды 2025-11-12", "2025-11-12", true)]
    [InlineData("Какие выезды у клиента Ромашка были 12 ноября 2025 года?", "2025-11-12", false)]
    [InlineData("А 12 ноября 2025 года?", null, false)]
    [InlineData("Какие выезды были с 2 по 12 ноября 2025 года?", null, false)]
    [InlineData("Выезды примерно 12 ноября 2025 года", null, false)]
    public void Active_intent_is_conservative_and_uses_the_latest_question(string question, string? date, bool fresh)
    {
        var intent = AssistantSearchIntent.From(question); Assert.Equal(date, intent.ExactDay); Assert.Equal(fresh, intent.FreshDateOnly);
    }

    [Fact]
    public void Latest_single_day_question_rejects_old_dates_and_unrequested_filters()
    {
        var intent = AssistantSearchIntent.From("напиши какие были выезды 12 ноября 2025 года");
        var old = AssistantTools.Validate(Call(Search(from: "2025-11-02", to: "2025-11-02")));
        Assert.Contains("2025-11-12", Assert.Throws<AssistantModelException>(() => intent.Validate("search_experiences", old)).Correction);
        var inherited = AssistantTools.Validate(Call(Search(clientId: 127)));
        Assert.Equal("filters", Assert.Throws<AssistantModelException>(() => intent.Validate("search_experiences", inherited)).Details!.Parameter);
        AssistantSearchIntent.From("Какие выезды у клиента Ромашка 12 ноября 2025 года?").Validate("search_experiences", inherited);
    }
}
