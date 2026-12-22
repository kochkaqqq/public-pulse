using System.Reflection;
using Application.Chats;
using Application.Interfaces;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Application.AiAssistant.Queries;

// Translated to fixed PostgreSQL functions, never evaluated on materialized records.
public static class AssistantText
{
    public static string Normalize(string document) => throw new NotSupportedException();
    public static MethodInfo NormalizeMethod => typeof(AssistantText).GetMethod(nameof(Normalize))!;
    public static bool Matches(string document, string query) => throw new NotSupportedException();
    public static float Rank(string document, string query) => throw new NotSupportedException();
    public static MethodInfo MatchesMethod => typeof(AssistantText).GetMethod(nameof(Matches))!;
    public static MethodInfo RankMethod => typeof(AssistantText).GetMethod(nameof(Rank))!;

    public static string Expand(string text)
    {
        text = text.Trim();
        if (text.Length > 500) throw ChatException.Invalid("Поисковая фраза слишком длинная.");
        // Keep all query concepts mandatory while normalizing common maintenance vocabulary.
        return System.Text.RegularExpressions.Regex.Replace(text, @"\b(меняли|поменяли|заменили|заменены|заменить)\b", "замена", System.Text.RegularExpressions.RegexOptions.IgnoreCase)
            .Replace("фильтрующие элементы", "фильтры", StringComparison.OrdinalIgnoreCase);
    }

    public static string Pattern(string text) => "%" + text.Trim().Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_") + "%";
    public static AssistantReference Reference(string type, int id, string title, bool archive, string evidence, int? parent = null)
        => new(type, id, title.Length > 200 ? title[..200] : title, archive, parent, $"/chats/assistant/entities/{type}/{id}", evidence.Length > 800 ? evidence[..800] : evidence);
}

public sealed record SearchClientsQuery(ChatActor Actor, string Text, int Limit = 20) : IRequest<SearchResult>;
public sealed record FindWorkersQuery(ChatActor Actor, string Text, int Limit = 20) : IRequest<IReadOnlyList<WorkerMatch>>;
public sealed record SearchRequestsQuery(ChatActor Actor, string Text, int? ClientId = null, DateTime? From = null,
    DateTime? To = null, int? Status = null, int? RequestType = null, int Limit = 20) : IRequest<SearchResult>;
public sealed record SearchExperiencesQuery(ChatActor Actor, string Text, int? ClientId = null, int? RequestId = null,
    int[]? WorkerIds = null, DateTime? From = null, DateTime? To = null, bool AllowPartial = false,
    int? MonthsAgo = null, bool WidenDate = false, int Limit = 20) : IRequest<SearchResult>;

public sealed class AssistantSearchHandlers(IDbContext db, ChatAccessPolicy access, IOptions<AssistantOptions> options, TimeProvider clock) :
    IRequestHandler<SearchClientsQuery, SearchResult>, IRequestHandler<FindWorkersQuery, IReadOnlyList<WorkerMatch>>,
    IRequestHandler<SearchRequestsQuery, SearchResult>, IRequestHandler<SearchExperiencesQuery, SearchResult>
{
    private int Limit(int value)
    {
        options.Value.EnsureEnabled();
        if (value < 1 || value > options.Value.MaxResults) throw ChatException.Invalid("Недопустимый размер результата.");
        return value;
    }

    private static void Dates(DateTime? from, DateTime? to)
    {
        if (from > to) throw ChatException.Invalid("from: начало периода не может быть позже to.");
    }

    public async Task<SearchResult> Handle(SearchClientsQuery r, CancellationToken ct)
    {
        var limit = Limit(r.Limit); await access.EnsureSessionAsync(r.Actor, ct);
        var text = AssistantText.Expand(r.Text); var pattern = AssistantText.Pattern(r.Text);
        var query = db.Clients.IgnoreQueryFilters().AsNoTracking();
        if (text.Length > 0) query = query.Where(c => EF.Functions.Like(AssistantText.Normalize(c.Name), pattern.ToLower())
            || EF.Functions.Like(AssistantText.Normalize(c.Address), pattern.ToLower())
            || AssistantText.Matches(c.Name + " " + c.Address + " " + (c.AdditionalInfo ?? ""), text));
        var rows = await query.OrderByDescending(c => text == "" ? 0 : AssistantText.Rank(c.Name + " " + c.Address + " " + (c.AdditionalInfo ?? ""), text))
            .ThenBy(c => c.ClientId).Select(c => new { c.ClientId, c.Name, c.Address, c.IsArchive, c.ParentId })
            .Take(limit + 1).ToListAsync(ct);
        return new(rows.Take(limit).Select(c => new AssistantSearchHit(AssistantText.Reference("client", c.ClientId, c.Name, c.IsArchive,
            c.Address + (c.ParentId.HasValue ? $"; родительский объект #{c.ParentId}" : "")),
            AssistantJson.Element(new { c.Name, c.Address, c.ParentId }))).ToArray(), false, null, rows.Count > limit);
    }

    public async Task<IReadOnlyList<WorkerMatch>> Handle(FindWorkersQuery r, CancellationToken ct)
    {
        var limit = Limit(r.Limit); await access.EnsureSessionAsync(r.Actor, ct);
        if (string.IsNullOrWhiteSpace(r.Text) || r.Text.Length > 120) throw ChatException.Invalid("Укажите фамилию.");
        var pattern = AssistantText.Pattern(r.Text).ToLower();
        return await db.Workers.IgnoreQueryFilters().AsNoTracking().Where(w => EF.Functions.Like(AssistantText.Normalize(w.Name), pattern))
            .OrderBy(w => w.WorkerId).Select(w => new WorkerMatch(w.WorkerId, w.Name)).Take(limit).ToListAsync(ct);
    }

    public async Task<SearchResult> Handle(SearchRequestsQuery r, CancellationToken ct)
    {
        var limit = Limit(r.Limit); await access.EnsureSessionAsync(r.Actor, ct); Dates(r.From, r.To);
        var text = AssistantText.Expand(r.Text); var query = db.Requests.IgnoreQueryFilters().AsNoTracking();
        if (r.ClientId.HasValue) query = query.Where(q => q.Client.ClientId == r.ClientId);
        if (r.From.HasValue) query = query.Where(q => q.Date >= r.From.Value.Date);
        if (r.To.HasValue) query = query.Where(q => q.Date <= r.To.Value.Date);
        if (r.ClientId is <= 0) throw ChatException.Invalid("clientId: нужен положительный ID или null, если фильтр по клиенту не задан. 0 недопустим.");
        if (r.Status.HasValue && !Enum.IsDefined(typeof(Domain.enums.Status), r.Status.Value)) throw ChatException.Invalid("Неизвестный статус.");
        if (r.RequestType.HasValue && !Enum.IsDefined(typeof(Domain.enums.RequestType), r.RequestType.Value)) throw ChatException.Invalid("Неизвестный тип заявки.");
        if (r.Status.HasValue) query = query.Where(q => (int)q.Status == r.Status.Value);
        if (r.RequestType.HasValue) query = query.Where(q => (int)q.RequestType == r.RequestType.Value);
        if (text.Length > 0) query = query.Where(q => AssistantText.Matches(q.ReasonRequest + " " + q.NecessaryFunds + " " + q.InternalInfo, text));
        var rows = await query.OrderByDescending(q => text == "" ? 0 : AssistantText.Rank(q.ReasonRequest + " " + q.NecessaryFunds + " " + q.InternalInfo, text))
            .ThenByDescending(q => q.Date).ThenBy(q => q.RequestId)
            .Select(q => new { q.RequestId, q.IsArchive, Client = new { q.Client.ClientId, q.Client.Name, q.Client.IsArchive }, q.ReasonRequest, q.Date, q.Status, q.RequestType }).Take(limit + 1).ToListAsync(ct);
        return new(rows.Take(limit).Select(q => new AssistantSearchHit(AssistantText.Reference("request", q.RequestId, $"Заявка #{q.RequestId} — {q.Client.Name}",
            q.IsArchive, $"{q.Date:yyyy-MM-dd}; {q.ReasonRequest}"),
            AssistantJson.Element(new { q.Date, q.ReasonRequest, q.Status, q.RequestType, q.Client }))).ToArray(), false, null, rows.Count > limit);
    }

    public async Task<SearchResult> Handle(SearchExperiencesQuery r, CancellationToken ct)
    {
        var limit = Limit(r.Limit); await access.EnsureSessionAsync(r.Actor, ct); Dates(r.From, r.To);
        if (r.ClientId is <= 0) throw ChatException.Invalid("clientId: нужен положительный ID или null. 0 недопустим.");
        if (r.RequestId is <= 0) throw ChatException.Invalid("requestId: нужен положительный ID или null. 0 недопустим.");
        if (r.WidenDate && !r.MonthsAgo.HasValue) throw ChatException.Invalid("widenDate: расширение разрешено только для monthsAgo; для точного периода укажите false.");
        if (r.WorkerIds is { Length: > 10 } || r.WorkerIds?.Any(id => id <= 0) == true)
            throw ChatException.Invalid("workerIds: не более 10 положительных ID; [] означает отсутствие фильтра.");
        if (r.MonthsAgo is < 0 or > 120) throw ChatException.Invalid("monthsAgo: допустимы 0..120 или null; 0 означает текущий месяц.");
        DateTime? from = r.From?.Date, to = r.To?.Date;
        if (r.MonthsAgo.HasValue)
        {
            if (from.HasValue || to.HasValue) throw ChatException.Invalid("monthsAgo: при заданных from/to передайте null; точный период и относительная дата взаимоисключающие.");
            var center = TimeZoneInfo.ConvertTime(clock.GetUtcNow(), TimeZoneInfo.FindSystemTimeZoneById(options.Value.TimeZone)).Date.AddMonths(-r.MonthsAgo.Value);
            var days = r.WidenDate ? 60 : 30; from = center.AddDays(-days); to = center.AddDays(days);
        }
        var text = AssistantText.Expand(r.Text);
        var basis = db.Experiences.IgnoreQueryFilters().AsNoTracking();
        if (r.ClientId.HasValue) basis = basis.Where(e => e.Request.Client.ClientId == r.ClientId);
        if (r.RequestId.HasValue) basis = basis.Where(e => e.Request.RequestId == r.RequestId);
        var query = basis;
        if (from.HasValue) query = query.Where(e => e.Date >= from.Value);
        if (to.HasValue) query = query.Where(e => e.Date <= to.Value);
        foreach (var worker in r.WorkerIds?.Distinct() ?? [])
            query = query.Where(e => e.Workers.Any(w => w.WorkerId == worker) || e.WorkerReportInfos.Any(w => w.WorkerId == worker));
        if (text.Length > 0) query = query.Where(e => AssistantText.Matches(e.DoneWork + " " + e.UsedMaterials + " " + e.WorkPlan + " " + e.RemainWork, text)
            || db.Reports.IgnoreQueryFilters().Any(q => q.ExperienceId == e.ExperienceId && AssistantText.Matches(q.DoneWork + " " + q.UsedMaterials + " " + q.RemainWork + " " + (q.ManagerComment ?? ""), text))
            || e.AdditionalWork != null && (EF.Functions.Like(AssistantText.Normalize(e.AdditionalWork.Description), AssistantText.Pattern(r.Text).ToLower()))
            || e.WorkerReportInfos.Any(w => w.Downtimes.Any(d => EF.Functions.Like(AssistantText.Normalize(d.Reason), AssistantText.Pattern(r.Text).ToLower())))
            || e.Report != null && e.Report.ReportReview != null && EF.Functions.Like(AssistantText.Normalize(e.Report.ReportReview.Comment), AssistantText.Pattern(r.Text).ToLower())
            || e.CheckList != null && e.CheckList.Items.Any(i => EF.Functions.Like(AssistantText.Normalize(i.Name + " " + (i.Value ?? "") + " " + (i.Notes ?? "")), AssistantText.Pattern(r.Text).ToLower())));
        var partial = false;
        if (r.AllowPartial && !await query.AnyAsync(ct)) { query = basis; partial = true; }
        // Rank performed work above planned work; retain facts so the model can explain mismatches.
        var rows = await query.OrderByDescending(e => text == "" ? 0 : 3 * AssistantText.Rank(e.DoneWork + " " + e.UsedMaterials, text) + AssistantText.Rank(e.WorkPlan + " " + e.RemainWork, text)
                + (db.Reports.IgnoreQueryFilters().Where(q => q.ExperienceId == e.ExperienceId).Select(q => (float?)(3 * AssistantText.Rank(q.DoneWork + " " + q.UsedMaterials, text))).Max() ?? 0))
            .ThenByDescending(e => e.Date).ThenBy(e => e.ExperienceId).Select(e => new {
                e.ExperienceId, e.IsArchive, e.Date, Client = new { e.Request.Client.ClientId, e.Request.Client.Name, e.Request.Client.IsArchive },
                Request = new { e.Request.RequestId, e.Request.ReasonRequest, e.Request.IsArchive }, e.DoneWork, e.WorkPlan, e.UsedMaterials, e.RemainWork, e.IsWorkDone,
                AssignedWorkers = e.Workers.Select(w => new { w.WorkerId, w.Name }).ToArray(),
                Participation = e.WorkerReportInfos.Select(w => new { w.WorkerId, w.Worker.Name, w.TimeStart, w.TimeEnd }).ToArray(),
                Report = db.Reports.IgnoreQueryFilters().Where(q => q.ExperienceId == e.ExperienceId)
                    .Select(q => new { q.ReportId, q.Date, q.DoneWork, q.UsedMaterials, q.RemainWork, q.IsArchive }).FirstOrDefault()
            }).Take(limit + 1).ToListAsync(ct);
        return new(rows.Take(limit).Select(e => new AssistantSearchHit(AssistantText.Reference("experience", e.ExperienceId,
            $"Выезд #{e.ExperienceId} — {e.Client.Name}", e.IsArchive,
            $"{e.Date:yyyy-MM-dd}; Выполнено: {e.DoneWork}; Отчёт: {e.Report?.DoneWork}; Материалы: {e.UsedMaterials}; План: {e.WorkPlan}; Назначены: {string.Join(", ", e.AssignedWorkers.Select(w => w.Name))}; Участие зарегистрировано: {string.Join(", ", e.Participation.Select(w => w.Name))}", e.ExperienceId),
            AssistantJson.Element(new { e.Date, e.Client, e.Request, e.DoneWork, e.WorkPlan, e.UsedMaterials, e.RemainWork, e.IsWorkDone, e.AssignedWorkers, e.Participation, e.Report }))).ToArray(),
            partial, partial ? "Точных совпадений нет: показаны кандидаты того же клиента/заявки без остальных ограничений." : r.WidenDate ? "Окно поиска расширено до ±60 дней." : null, rows.Count > limit);
    }
}
