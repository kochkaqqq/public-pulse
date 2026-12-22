using Application.Chats;
using Application.Interfaces;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Application.AiAssistant.Queries;

public sealed record GetAssistantEntityQuery(ChatActor Actor, string EntityType, int Id) : IRequest<AssistantEntity>;

public sealed class GetAssistantEntityHandler(IDbContext db, ChatAccessPolicy access, IOptions<AssistantOptions> options)
    : IRequestHandler<GetAssistantEntityQuery, AssistantEntity>
{
    public async Task<AssistantEntity> Handle(GetAssistantEntityQuery r, CancellationToken ct)
    {
        options.Value.EnsureEnabled(); await access.EnsureSessionAsync(r.Actor, ct);
        if (r.Id <= 0) throw ChatException.Invalid("Некорректный идентификатор.");
        switch (r.EntityType)
        {
            case "client":
                var c = await db.Clients.IgnoreQueryFilters().AsNoTracking().Where(c => c.ClientId == r.Id)
                    .Select(c => new { c.ClientId, c.Name, c.Address, c.Contact, c.EMail, c.Phone, c.InternalInfo,
                        c.AdditionalInfo, c.CreatedDate, c.ParentId, c.IsArchive,
                        ChildrenHasMore = c.Children.Count > 20,
                        Children = c.Children.OrderBy(x => x.ClientId).Select(x => new { x.ClientId, x.Name, x.IsArchive }).Take(20).ToArray() })
                    .SingleOrDefaultAsync(ct) ?? throw ChatException.Unavailable();
                return new(AssistantText.Reference("client", c.ClientId, c.Name, c.IsArchive, c.Address), AssistantJson.Element(c));
            case "request":
                var q = await db.Requests.IgnoreQueryFilters().AsNoTracking().Where(q => q.RequestId == r.Id)
                    .Select(q => new { q.RequestId, q.Date, q.ReasonRequest, q.NecessaryFunds, q.InternalInfo, q.Status,
                        q.RequestType, q.ParentId, q.IsArchive, q.FinishedAt, q.ClosedByActAt,
                        Client = new { q.Client.ClientId, q.Client.Name, q.Client.IsArchive },
                        ExperiencesHasMore = q.Experiencies!.Count > 20,
                        Experiences = q.Experiencies!.OrderByDescending(e => e.Date).Select(e => new { e.ExperienceId, e.Date, e.IsArchive }).Take(20).ToArray() })
                    .SingleOrDefaultAsync(ct) ?? throw ChatException.Unavailable();
                return new(AssistantText.Reference("request", q.RequestId, $"Заявка #{q.RequestId} — {q.Client.Name}", q.IsArchive, q.ReasonRequest), AssistantJson.Element(q));
            case "experience":
                var e = await db.Experiences.IgnoreQueryFilters().AsNoTracking().Where(e => e.ExperienceId == r.Id)
                    .Select(e => new { e.ExperienceId, e.Date, e.Garant, e.WorkPlan, e.DoneWork, e.UsedMaterials, e.RemainWork,
                        e.IsWorkDone, e.IsWorkPlaceClean, e.IsTaskAccepted, e.TimeStart, e.TimeEnd, e.ReportState, e.IsArchive,
                        Request = new { e.Request.RequestId, e.Request.ReasonRequest, e.Request.IsArchive },
                        Client = new { e.Request.Client.ClientId, e.Request.Client.Name, e.Request.Client.Address, e.Request.Client.IsArchive },
                        AssignedWorkers = e.Workers.Select(w => new { w.WorkerId, w.Name }).ToArray(),
                        Participation = e.WorkerReportInfos.Select(w => new { w.WorkerId, w.Worker.Name, w.TimeStart, w.TimeEnd,
                            w.Latitude, w.Longitude, w.Location,
                            Downtimes = w.Downtimes.Select(d => new { d.Id, d.TimeStart, d.TimeEnd, d.Reason, d.Comment }).ToArray() }).ToArray(),
                        CheckList = e.CheckList == null ? null : new { e.CheckList.CheckListId, e.CheckList.EquipmentWorkedCount,
                            e.CheckList.EquipmentNames, Items = e.CheckList.Items.Select(i => new { i.CheckListItemId, i.Name, i.ValueType, i.Value, i.Notes, i.EquipmentValues }).ToArray() },
                        AdditionalWork = e.AdditionalWork == null ? null : new { e.AdditionalWork.AdditionalWorkId, e.AdditionalWork.Description, e.AdditionalWork.UsedMaterials, e.AdditionalWork.IsSignedByHead }
                    }).SingleOrDefaultAsync(ct) ?? throw ChatException.Unavailable();
                var report = await db.Reports.IgnoreQueryFilters().AsNoTracking().Where(q => q.ExperienceId == r.Id)
                    .Select(q => new { q.ReportId, q.IsArchive, q.Date, q.StartTime, q.EndTime, q.DoneWork, q.UsedMaterials,
                        q.RemainWork, q.FutureEquipment, q.IsWorkDone, q.IsWorkplaceClean, q.IsWorkAccept, q.ManagerComment, q.Status,
                        Review = q.ReportReview == null ? null : new { q.ReportReview.ReportReviewId, q.ReportReview.Status,
                            q.ReportReview.Comment, q.ReportReview.CreatedAt } }).SingleOrDefaultAsync(ct);
                return new(AssistantText.Reference("experience", e.ExperienceId, $"Выезд #{e.ExperienceId} — {e.Client.Name}",
                    e.IsArchive, $"Выполнено: {e.DoneWork}; Отчёт: {report?.DoneWork}; План: {e.WorkPlan}", e.ExperienceId), AssistantJson.Element(new { Experience = e, Report = report }));
            default: throw ChatException.Invalid("Поддерживаются client, request и experience.");
        }
    }
}
