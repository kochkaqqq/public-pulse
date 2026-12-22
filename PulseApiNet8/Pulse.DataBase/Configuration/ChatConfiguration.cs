using Domain;
using Domain.Chats;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Office.DataBase.Configuration;

public class ChatConfiguration : IEntityTypeConfiguration<Chat>, IEntityTypeConfiguration<ChatMember>,
    IEntityTypeConfiguration<ChatMessage>, IEntityTypeConfiguration<ChatAttachment>,
    IEntityTypeConfiguration<ChatFrozenWorkerMember>, IEntityTypeConfiguration<NotificationDevice>
{
    public void Configure(EntityTypeBuilder<Chat> b)
    {
        b.ToTable("Chats", t => {
            t.HasCheckConstraint("CK_Chat_Kind", "\"Kind\" IN ('direct','group','general','managerTask','experience','assistant')");
            t.HasCheckConstraint("CK_Chat_Context", """
                ("Kind" = 'direct' AND "DirectAdminLowId" IS NOT NULL AND "DirectAdminHighId" IS NOT NULL AND "DirectAdminHighId" > "DirectAdminLowId" AND "OwnerAdminId" IS NULL AND "OriginEntityId" IS NULL AND "ManagerTaskId" IS NULL AND "ExperienceId" IS NULL)
                OR ("Kind" = 'group' AND "DirectAdminLowId" IS NULL AND "DirectAdminHighId" IS NULL AND "OriginEntityId" IS NULL AND "ManagerTaskId" IS NULL AND "ExperienceId" IS NULL)
                OR ("Kind" = 'assistant' AND "OwnerAdminId" IS NOT NULL AND "DirectAdminLowId" IS NULL AND "DirectAdminHighId" IS NULL AND "OriginEntityId" IS NULL AND "ManagerTaskId" IS NULL AND "ExperienceId" IS NULL)
                OR ("Kind" = 'general' AND "OwnerAdminId" IS NULL AND "DirectAdminLowId" IS NULL AND "DirectAdminHighId" IS NULL AND "OriginEntityId" IS NULL AND "ManagerTaskId" IS NULL AND "ExperienceId" IS NULL)
                OR ("Kind" = 'managerTask' AND "ManagerTaskId" = "OriginEntityId" AND "ManagerTaskId" IS NOT NULL AND "ExperienceId" IS NULL AND "OwnerAdminId" IS NULL AND "DirectAdminLowId" IS NULL AND "DirectAdminHighId" IS NULL)
                OR ("Kind" = 'experience' AND "OriginEntityId" IS NOT NULL AND "ManagerTaskId" IS NULL AND "OwnerAdminId" IS NULL AND "DirectAdminLowId" IS NULL AND "DirectAdminHighId" IS NULL AND (("ExperienceId" = "OriginEntityId" AND "ExperienceId" IS NOT NULL AND "ContextDeletedAt" IS NULL) OR ("ExperienceId" IS NULL AND "ContextDeletedAt" IS NOT NULL)))
                """);
        });
        b.HasKey(x => x.Id);
        b.Property(x => x.CreatedAt).HasColumnType("timestamp with time zone");
        b.Property(x => x.LastMessageAt).HasColumnType("timestamp with time zone");
        b.Property(x => x.ContextDeletedAt).HasColumnType("timestamp with time zone");
        b.Property(x => x.Kind).HasMaxLength(24);
        b.Property(x => x.Title).HasMaxLength(120);
        b.Property(x => x.ContextSnapshot).HasColumnType("jsonb");
        b.HasIndex(x => x.OwnerAdminId).IsUnique().HasFilter("\"Kind\" = 'assistant'");
        b.HasIndex(x => x.Kind).IsUnique().HasFilter("\"Kind\" = 'general'");
        b.HasIndex(x => new { x.DirectAdminLowId, x.DirectAdminHighId }).IsUnique().HasFilter("\"Kind\" = 'direct'");
        b.HasIndex(x => new { x.Kind, x.OriginEntityId }).IsUnique().HasFilter("\"OriginEntityId\" IS NOT NULL");
        b.HasIndex(x => new { x.LastMessageAt, x.Id });
        b.HasOne<Admin>().WithMany().HasForeignKey(x => x.OwnerAdminId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<Admin>().WithMany().HasForeignKey(x => x.DirectAdminLowId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<Admin>().WithMany().HasForeignKey(x => x.DirectAdminHighId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<ManagerTask>().WithMany().HasForeignKey(x => x.ManagerTaskId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<Experience>().WithMany().HasForeignKey(x => x.ExperienceId).OnDelete(DeleteBehavior.SetNull);
        b.HasMany(x => x.Members).WithOne().HasForeignKey(x => x.ChatId);
        b.HasMany(x => x.Messages).WithOne().HasForeignKey(x => x.ChatId);
        b.HasMany(x => x.FrozenWorkers).WithOne().HasForeignKey(x => x.ChatId);
    }

    public void Configure(EntityTypeBuilder<ChatMember> b)
    {
        b.ToTable("ChatMembers");
        b.HasKey(x => new { x.ChatId, x.AdminId });
        b.Property(x => x.JoinedAt).HasColumnType("timestamp with time zone");
        b.Property(x => x.LeftAt).HasColumnType("timestamp with time zone");
        b.HasIndex(x => new { x.AdminId, x.ChatId });
        b.HasOne<Admin>().WithMany().HasForeignKey(x => x.AdminId).OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<ChatFrozenWorkerMember> b)
    {
        b.ToTable("ChatFrozenWorkerMembers");
        b.HasKey(x => new { x.ChatId, x.AdminId });
        b.HasOne<Admin>().WithMany().HasForeignKey(x => x.AdminId).OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<ChatMessage> b)
    {
        b.ToTable("ChatMessages", t => t.HasCheckConstraint("CK_ChatMessage_Author", "(\"AuthorKind\" = 'user' AND \"AuthorAdminId\" IS NOT NULL) OR (\"AuthorKind\" = 'assistant' AND \"AuthorAdminId\" IS NULL AND \"AssistantRunId\" IS NOT NULL)"));
        b.Property(x => x.AuthorKind).HasMaxLength(16).HasDefaultValue("user");
        b.Property(x => x.ReferencesJson).HasColumnType("jsonb");
        b.HasIndex(x => x.AssistantRunId).IsUnique().HasFilter("\"AuthorKind\" = 'assistant'");
        b.HasKey(x => x.Id);
        b.Property(x => x.CreatedAt).HasColumnType("timestamp with time zone");
        b.Property(x => x.EditedAt).HasColumnType("timestamp with time zone");
        b.Property(x => x.DeletedAt).HasColumnType("timestamp with time zone");
        b.HasAlternateKey(x => new { x.ChatId, x.Id });
        b.HasIndex(x => new { x.ChatId, x.Sequence }).IsUnique();
        b.HasIndex(x => new { x.AuthorAdminId, x.ClientMessageId }).IsUnique();
        b.HasIndex(x => new { x.ChatId, x.AuthorAdminId, x.Sequence });
        b.Property(x => x.Text).HasMaxLength(16384); // 4096 Unicode scalars can occupy more UTF-16 code units.
        b.Property(x => x.RequestFingerprint).HasMaxLength(64);
        b.Property(x => x.Version).IsConcurrencyToken();
        b.HasOne<Admin>().WithMany().HasForeignKey(x => x.AuthorAdminId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<ChatMessage>().WithMany().HasForeignKey(x => new { x.ChatId, x.ReplyToMessageId })
            .HasPrincipalKey(x => new { x.ChatId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        b.HasMany(x => x.Attachments).WithOne().HasForeignKey(x => new { x.ChatId, x.MessageId })
            .HasPrincipalKey(x => new { x.ChatId, x.Id }).OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<ChatAttachment> b)
    {
        b.ToTable("ChatAttachments");
        b.HasKey(x => x.Id);
        b.Property(x => x.CreatedAt).HasColumnType("timestamp with time zone");
        b.Property(x => x.ExpiresAt).HasColumnType("timestamp with time zone");
        b.Property(x => x.DeletedAt).HasColumnType("timestamp with time zone");
        b.HasIndex(x => new { x.State, x.ExpiresAt });
        b.Property(x => x.State).HasMaxLength(24);
        b.Property(x => x.StorageKey).HasMaxLength(256);
        b.Property(x => x.OriginalFileName).HasMaxLength(255);
        b.Property(x => x.ContentType).HasMaxLength(128);
        b.HasOne<Chat>().WithMany().HasForeignKey(x => x.ChatId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<Admin>().WithMany().HasForeignKey(x => x.UploadedByAdminId).OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<NotificationDevice> b)
    {
        b.ToTable("NotificationDevices");
        b.HasKey(x => x.Id);
        b.Property(x => x.CreatedAt).HasColumnType("timestamp with time zone");
        b.Property(x => x.UpdatedAt).HasColumnType("timestamp with time zone");
        b.HasIndex(x => x.InstallationId).IsUnique();
        b.HasIndex(x => x.TokenHash).IsUnique();
        b.Property(x => x.Token).HasMaxLength(4096);
        b.Property(x => x.TokenHash).HasMaxLength(64);
        b.Property(x => x.Platform).HasMaxLength(16);
        b.Property(x => x.Provider).HasMaxLength(16);
        b.HasOne<Admin>().WithMany().HasForeignKey(x => x.AdminId).OnDelete(DeleteBehavior.Restrict);
    }
}
