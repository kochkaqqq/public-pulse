using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Infrastructure;

namespace Application.Interfaces
{
    public interface IDbContext
    {
        DbSet<DeveloperTicket> DeveloperTickets { get; }
        DbSet<Domain.Chats.AssistantRun> AssistantRuns { get; }
        DbSet<Domain.Chats.Chat> Chats { get; }
        DbSet<Domain.Chats.ChatMember> ChatMembers { get; }
        DbSet<Domain.Chats.ChatMessage> ChatMessages { get; }
        DbSet<Domain.Chats.ChatAttachment> ChatAttachments { get; }
        DbSet<Domain.Chats.ChatFrozenWorkerMember> ChatFrozenWorkerMembers { get; }
        DbSet<Domain.Chats.NotificationDevice> NotificationDevices { get; }
        DbSet<Manager> Managers { get; set; }
        DbSet<Client> Clients { get; set; }
        DbSet<Request> Requests { get; set; }
        DbSet<Worker> Workers { get; set; }
        DbSet<Experience> Experiences { get; set; }
        DbSet<Report> Reports { get; set; }
        DbSet<Log> Logs { get; set; }
        DbSet<Document> Documents { get; set; }
		DbSet<MediaFile> MediaFiles { get; set; }
		DbSet<Domain.WorkerReportInfo> WorkerReportInfos { get; set; }
		DbSet<Domain.WorkerDowntime> WorkerDowntimes { get; set; }
		DbSet<ClientMessage> ClientMessages { get; set; }
        DbSet<WorkerSkip> WorkerSkips { get; set; }
        DbSet<ReportReview> ReportReviews { get; set; }
        DbSet<ExperienceWorkAssessment> ExperienceWorkAssessments { get; set; }
        DbSet<Admin> Admins { get; set; }
        DbSet<Role> Roles { get; set; }
        DbSet<AdminRole> AdminRoles { get; set; }
        DbSet<RefreshToken> RefreshTokens { get; set; }
		DbSet<Domain.CheckListTemplate> CheckListTemplates { get; set; }
		DbSet<Domain.CheckListTemplateItem> CheckListTemplateItems { get; set; }
		DbSet<Domain.ExperienceCheckList> ExperienceCheckLists { get; set; }
		DbSet<Domain.ExperienceCheckListItem> ExperienceCheckListItems { get; set; }
		DbSet<Domain.AdditionalWork> AdditionalWorks { get; set; }
		DbSet<Domain.ManagerTask> ManagerTasks { get; set; }
		DbSet<Domain.PlannedMaintenance> PlannedMaintenances { get; set; }
		DbSet<Domain.PlannedMaintenanceItem> PlannedMaintenanceItems { get; set; }
		DbSet<Domain.ExperienceEmailLog> ExperienceEmailLogs { get; set; }

		ChangeTracker ChangeTracker { get; }
		DatabaseFacade Database { get; }

        Task<int> SaveChangesAsync(CancellationToken cancellationToken);
        bool DeferChangeNotifications { get; set; }
        Task NotifyCommittedChangesAsync(CancellationToken cancellationToken);
    }
}
