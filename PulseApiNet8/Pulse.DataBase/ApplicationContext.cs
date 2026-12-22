using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Domain;
using Application.Interfaces;
using Office.DataBase.Configuration;
using Domain.Interfaces;
using Domain.DTO.Realtime;

namespace Office.DataBase
{
    public class ApplicationContext : DbContext, IDbContext
    {
        private readonly IRealtimeNotifier? _realtimeNotifier;
        private readonly List<EntityChangeEvent> _transactionChanges = new();
        private Guid? _notificationTransactionId;
        public bool DeferChangeNotifications { get; set; }

        public DbSet<DeveloperTicket> DeveloperTickets => Set<DeveloperTicket>();
        public DbSet<Domain.Chats.AssistantRun> AssistantRuns => Set<Domain.Chats.AssistantRun>();
        public DbSet<Domain.Chats.Chat> Chats => Set<Domain.Chats.Chat>();
        public DbSet<Domain.Chats.ChatMember> ChatMembers => Set<Domain.Chats.ChatMember>();
        public DbSet<Domain.Chats.ChatMessage> ChatMessages => Set<Domain.Chats.ChatMessage>();
        public DbSet<Domain.Chats.ChatAttachment> ChatAttachments => Set<Domain.Chats.ChatAttachment>();
        public DbSet<Domain.Chats.ChatFrozenWorkerMember> ChatFrozenWorkerMembers => Set<Domain.Chats.ChatFrozenWorkerMember>();
        public DbSet<Domain.Chats.NotificationDevice> NotificationDevices => Set<Domain.Chats.NotificationDevice>();

        public DbSet<Manager> Managers { get; set; }
        public DbSet<Client> Clients { get; set; }
        public DbSet<Request> Requests { get; set; }
        public DbSet<Worker> Workers { get; set; }
        public DbSet<Experience> Experiences { get; set; }
        public DbSet<Report> Reports { get; set; }
        public DbSet<Log> Logs { get; set; }
        public DbSet<Document> Documents { get; set; }
        public DbSet<MediaFile> MediaFiles { get; set; }
        public DbSet<WorkerReportInfo> WorkerReportInfos { get; set; }
        public DbSet<WorkerDowntime> WorkerDowntimes { get; set; }
        public DbSet<ClientMessage> ClientMessages { get; set; }
        public DbSet<WorkerSkip> WorkerSkips { get; set; }
        public DbSet<ReportReview> ReportReviews { get; set; }
        public DbSet<ExperienceWorkAssessment> ExperienceWorkAssessments { get; set; }
        public DbSet<Admin> Admins { get; set; }
        public DbSet<Role> Roles { get; set; }
        public DbSet<AdminRole> AdminRoles { get; set; }
        public DbSet<RefreshToken> RefreshTokens { get; set; }
        public DbSet<CheckListTemplate> CheckListTemplates { get; set; }
        public DbSet<CheckListTemplateItem> CheckListTemplateItems { get; set; }
        public DbSet<ExperienceCheckList> ExperienceCheckLists { get; set; }
        public DbSet<ExperienceCheckListItem> ExperienceCheckListItems { get; set; }
        public DbSet<AdditionalWork> AdditionalWorks { get; set; }
        public DbSet<ManagerTask> ManagerTasks { get; set; }
        public DbSet<PlannedMaintenance> PlannedMaintenances { get; set; }
        public DbSet<PlannedMaintenanceItem> PlannedMaintenanceItems { get; set; }
        public DbSet<ExperienceEmailLog> ExperienceEmailLogs { get; set; }

        public ApplicationContext(DbContextOptions<ApplicationContext> options, IRealtimeNotifier? realtimeNotifier = null) : base(options)
        {
            _realtimeNotifier = realtimeNotifier;
        }

        protected override void OnConfiguring(DbContextOptionsBuilder optionsBuilder)
        {
            optionsBuilder.AddInterceptors(RealtimeTransactionInterceptor.Instance);
            base.OnConfiguring(optionsBuilder);
        }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
			modelBuilder.HasDefaultSchema("public");
            modelBuilder.HasDbFunction(Application.AiAssistant.Queries.AssistantText.NormalizeMethod).HasName("pulse_ai_normalize").IsBuiltIn();
            modelBuilder.HasDbFunction(Application.AiAssistant.Queries.AssistantText.MatchesMethod).HasName("pulse_ai_matches").IsBuiltIn();
            modelBuilder.HasDbFunction(Application.AiAssistant.Queries.AssistantText.RankMethod).HasName("pulse_ai_rank").IsBuiltIn();

			modelBuilder.ApplyConfigurationsFromAssembly(typeof(ClientEntityConfiguration).Assembly);
		}

		public override async Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
		{
            var deletedEntities = ChangeTracker.Entries().Where(e => e.State == EntityState.Deleted && e.Entity is IArchivable).ToList();

            foreach (var entity in deletedEntities)
            {
                entity.State = EntityState.Modified;
                ((IArchivable)entity.Entity).IsArchive = true;
            }

            var pendingChanges = _realtimeNotifier != null ? CapturePendingChanges() : null;

			var result = await base.SaveChangesAsync(cancellationToken);

            if (_realtimeNotifier != null && pendingChanges != null && pendingChanges.Count > 0)
            {
                try
                {
                    var events = BuildChangeEvents(pendingChanges);
                    if (events.Count > 0)
                    {
                        if (Database.CurrentTransaction is { } transaction)
                        {
                            // Every explicit transaction must publish after commit, including
                            // callers that do not opt into the legacy defer flag.
                            if (_notificationTransactionId != transaction.TransactionId)
                                _transactionChanges.Clear();
                            _notificationTransactionId = transaction.TransactionId;
                            _transactionChanges.AddRange(events);
                        }
                        else
                            await _realtimeNotifier.NotifyEntityChangesAsync(events, cancellationToken);
                    }
                }
                catch
                {
                    // Realtime notification failure must not fail the database transaction
                }
            }

			return result;
		}

        public async Task NotifyCommittedChangesAsync(CancellationToken cancellationToken)
        {
            DeferChangeNotifications = false;
            var changes = _transactionChanges.ToArray();
            _transactionChanges.Clear();
            _notificationTransactionId = null;
            if (_realtimeNotifier == null || changes.Length == 0) return;
            try
            {
                await _realtimeNotifier.NotifyEntityChangesAsync(changes, cancellationToken);
            }
            catch
            {
                // The data is already committed; notification failures cannot roll it back.
            }
        }

        internal Task PublishTransactionChangesAsync(Guid transactionId)
            => _notificationTransactionId == transactionId
                ? NotifyCommittedChangesAsync(CancellationToken.None)
                : Task.CompletedTask;

        internal void DiscardTransactionChanges(Guid transactionId)
        {
            if (_notificationTransactionId != transactionId) return;
            _transactionChanges.Clear();
            _notificationTransactionId = null;
            DeferChangeNotifications = false;
        }

        private class PendingEntityChange
        {
            public EntityEntry Entry { get; set; } = null!;
            public object Entity { get; set; } = null!;
            public string Action { get; set; } = string.Empty;
            public DateTime? OldDate { get; set; }
        }

        private List<PendingEntityChange> CapturePendingChanges()
        {
            var pending = new List<PendingEntityChange>();

            foreach (var entry in ChangeTracker.Entries())
            {
                if (entry.State == EntityState.Unchanged || entry.State == EntityState.Detached)
                    continue;

                string action;
                if (entry.State == EntityState.Added)
                {
                    action = "created";
                }
                else if (entry.State == EntityState.Deleted)
                {
                    action = "deleted";
                }
                else if (entry.State == EntityState.Modified)
                {
                    if (entry.Entity is IArchivable arch && arch.IsArchive)
                    {
                        var isArchiveProp = entry.Property(nameof(IArchivable.IsArchive));
                        if (isArchiveProp.IsModified && !(bool)(isArchiveProp.OriginalValue ?? false))
                        {
                            action = "deleted";
                        }
                        else
                        {
                            action = "updated";
                        }
                    }
                    else
                    {
                        action = "updated";
                    }
                }
                else
                {
                    continue;
                }

                DateTime? oldDate = null;
                if (entry.Entity is Experience)
                {
                    var dateProp = entry.Property(nameof(Experience.Date));
                    if (dateProp.IsModified && dateProp.OriginalValue is DateTime origDt)
                    {
                        oldDate = origDt;
                    }
                }
                else if (entry.Entity is WorkerSkip)
                {
                    var dateProp = entry.Property(nameof(WorkerSkip.DateTime));
                    if (dateProp.IsModified && dateProp.OriginalValue is DateTime origDt)
                    {
                        oldDate = origDt;
                    }
                }

                pending.Add(new PendingEntityChange
                {
                    Entry = entry,
                    Entity = entry.Entity,
                    Action = action,
                    OldDate = oldDate
                });
            }

            return pending;
        }

        private List<EntityChangeEvent> BuildChangeEvents(List<PendingEntityChange> pendingList)
        {
            var events = new List<EntityChangeEvent>();

            foreach (var item in pendingList)
            {
                var evt = CreateChangeEvent(item.Entity, item.Entry, item.Action);
                if (evt != null)
                {
                    events.Add(evt);
                }

                if (item.OldDate.HasValue)
                {
                    var oldDateStr = item.OldDate.Value.ToString("yyyy-MM-dd");
                    if (evt != null && evt.Date != oldDateStr)
                    {
                        events.Add(new EntityChangeEvent
                        {
                            EntityType = evt.EntityType,
                            Action = "updated",
                            EntityId = evt.EntityId,
                            WorkerId = evt.WorkerId,
                            RequestId = evt.RequestId,
                            ClientId = evt.ClientId,
                            Date = oldDateStr
                        });
                    }
                }
            }

            return events.DistinctBy(e => (e.EntityType, e.Action, e.EntityId,
                e.Date, e.ClientId, e.RequestId, e.WorkerId)).ToList();
        }

        private EntityChangeEvent? CreateChangeEvent(object entity, EntityEntry entry, string action)
        {
            switch (entity)
            {
                case Experience exp:
                    return new EntityChangeEvent
                    {
                        EntityType = "experiences",
                        Action = action,
                        EntityId = exp.ExperienceId,
                        Date = exp.Date != default ? exp.Date.ToString("yyyy-MM-dd") : null,
                        RequestId = exp.Request?.RequestId ?? TryGetIntProperty(entry, "RequestId")
                    };

                case WorkerSkip ws:
                    return new EntityChangeEvent
                    {
                        EntityType = "worker_skips",
                        Action = action,
                        WorkerId = ws.WorkerId,
                        Date = ws.DateTime != default ? ws.DateTime.ToString("yyyy-MM-dd") : null
                    };

                case Request req:
                    return new EntityChangeEvent
                    {
                        EntityType = "requests",
                        Action = action,
                        EntityId = req.RequestId,
                        Date = req.Date != default ? req.Date.ToString("yyyy-MM-dd") : null,
                        ClientId = req.Client?.ClientId ?? TryGetIntProperty(entry, "ClientId")
                    };

                case Manager manager:
                    return new EntityChangeEvent { EntityType = "managers", Action = action, EntityId = manager.ManagerId };

                case Worker w:
                    return new EntityChangeEvent
                    {
                        EntityType = "workers",
                        Action = action,
                        EntityId = w.WorkerId,
                        WorkerId = w.WorkerId
                    };

                case ManagerTask mt:
                    return new EntityChangeEvent
                    {
                        EntityType = "manager_tasks",
                        Action = action,
                        EntityId = mt.ManagerTaskId
                    };

                case Report r:
                    return new EntityChangeEvent
                    {
                        EntityType = "reports",
                        Action = action,
                        EntityId = r.ReportId,
                        Date = r.Date != default ? r.Date.ToString("yyyy-MM-dd") : null,
                        WorkerId = r.Worker?.WorkerId ?? TryGetIntProperty(entry, "WorkerId")
                    };

                case PlannedMaintenance pm:
                    return new EntityChangeEvent
                    {
                        EntityType = "planned_maintenances",
                        Action = action,
                        EntityId = pm.PlannedMaintenanceId,
                        ClientId = pm.ClientId > 0 ? pm.ClientId : TryGetIntProperty(entry, "ClientId")
                    };

                case PlannedMaintenanceItem pmi:
                    return new EntityChangeEvent
                    {
                        EntityType = "planned_maintenances",
                        Action = action,
                        EntityId = pmi.PlannedMaintenanceItemId,
                        ClientId = pmi.PlannedMaintenance?.ClientId ?? TryGetIntProperty(entry, "ClientId")
                    };

                case Client c:
                    return new EntityChangeEvent
                    {
                        EntityType = "clients",
                        Action = action,
                        EntityId = c.ClientId,
                        ClientId = c.ClientId
                    };

                case AdditionalWork aw:
                    return new EntityChangeEvent
                    {
                        EntityType = "additional_works",
                        Action = action,
                        EntityId = aw.AdditionalWorkId
                    };

                case ClientMessage message:
                    return new EntityChangeEvent { EntityType = "client_messages", Action = action, EntityId = message.Id };

                case CheckListTemplate template:
                    return new EntityChangeEvent { EntityType = "checklist_templates", Action = action, EntityId = template.CheckListTemplateId };

                case CheckListTemplateItem templateItem:
                    return new EntityChangeEvent { EntityType = "checklist_templates", Action = "updated", EntityId = templateItem.CheckListTemplateId };

                case ReportReview review:
                    return new EntityChangeEvent { EntityType = "reports", Action = "updated", EntityId = review.ReportId };

                case MediaFile media:
                    return new EntityChangeEvent { EntityType = "reports", Action = "updated", EntityId = media.Report?.ReportId ?? TryGetIntProperty(entry, "ReportId") };

                case Document:
                    // A document can have several request owners. Consumers refresh
                    // the family instead of mistaking its ID for a request ID.
                    return new EntityChangeEvent { EntityType = "requests", Action = "updated" };

                case ExperienceEmailLog emailLog:
                    return new EntityChangeEvent { EntityType = "experiences", Action = "updated", EntityId = emailLog.ExperienceId };

                case Admin:
                case AdminRole:
                    return new EntityChangeEvent { EntityType = "accounts", Action = "updated" };

                case WorkerReportInfo wri:
                    return new EntityChangeEvent
                    {
                        EntityType = "experiences",
                        Action = "updated",
                        EntityId = wri.ExperienceId,
                        WorkerId = wri.WorkerId
                    };

                case WorkerDowntime wd:
                    return new EntityChangeEvent
                    {
                        EntityType = "experiences",
                        Action = "updated",
                        EntityId = wd.ExperienceId,
                        WorkerId = wd.WorkerId
                    };

                case ExperienceCheckList ecl:
                    return new EntityChangeEvent
                    {
                        EntityType = "experiences",
                        Action = "updated",
                        EntityId = ecl.ExperienceId
                    };

                case ExperienceCheckListItem ecli:
                    return new EntityChangeEvent
                    {
                        EntityType = "experiences",
                        Action = "updated",
                        EntityId = ecli.CheckList?.ExperienceId ?? TryGetIntProperty(entry, "ExperienceId")
                    };

                default:
                    // EF represents implicit many-to-many rows as property bags.
                    // Relationship-only writes do not modify either owner entity.
                    if (entry.Metadata.GetForeignKeys().Any(f => f.PrincipalEntityType.ClrType == typeof(Experience))
                        && entry.Metadata.GetForeignKeys().Any(f => f.PrincipalEntityType.ClrType == typeof(Worker)))
                        return new EntityChangeEvent { EntityType = "experiences", Action = "updated" };
                    if (entry.Metadata.GetForeignKeys().Any(f => f.PrincipalEntityType.ClrType == typeof(Request))
                        && entry.Metadata.GetForeignKeys().Any(f => f.PrincipalEntityType.ClrType == typeof(Document)))
                        return new EntityChangeEvent { EntityType = "requests", Action = "updated" };
                    return null;
            }
        }

        private static int? TryGetIntProperty(EntityEntry entry, string propertyName)
        {
            try
            {
                var prop = entry.Properties.FirstOrDefault(p => string.Equals(p.Metadata.Name, propertyName, StringComparison.OrdinalIgnoreCase));
                if (prop?.CurrentValue != null && int.TryParse(prop.CurrentValue.ToString(), out int val))
                {
                    return val;
                }
            }
            catch
            {
            }
            return null;
        }
	}
}
