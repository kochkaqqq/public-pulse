using Domain.Chats;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Office.DataBase.Configuration;

public sealed class AssistantConfiguration : IEntityTypeConfiguration<AssistantRun>
{
    public void Configure(EntityTypeBuilder<AssistantRun> b)
    {
        b.ToTable("AssistantRuns", t => t.HasCheckConstraint("CK_AssistantRun_Status", "\"Status\" IN ('queued','running','completed','failed','cancelled')"));
        b.HasKey(r => r.Id);
        b.Property(r => r.Status).HasMaxLength(16);
        b.Property(r => r.ErrorCode).HasMaxLength(80);
        b.Property(r => r.CreatedAt).HasColumnType("timestamp with time zone");
        b.Property(r => r.AvailableAt).HasColumnType("timestamp with time zone");
        b.Property(r => r.LeaseExpiresAt).HasColumnType("timestamp with time zone");
        b.Property(r => r.FinishedAt).HasColumnType("timestamp with time zone");
        b.HasIndex(r => r.QuestionMessageId).IsUnique();
        b.HasIndex(r => r.AnswerMessageId).IsUnique();
        b.HasIndex(r => r.ChatId).IsUnique().HasFilter("\"Status\" IN ('queued','running')");
        b.HasIndex(r => new { r.Status, r.AvailableAt, r.CreatedAt });
        b.HasOne<Chat>().WithMany().HasForeignKey(r => r.ChatId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<ChatMessage>().WithMany().HasForeignKey(r => new { r.ChatId, r.QuestionMessageId })
            .HasPrincipalKey(m => new { m.ChatId, m.Id }).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<ChatMessage>().WithMany().HasForeignKey(r => new { r.ChatId, r.AnswerMessageId })
            .HasPrincipalKey(m => new { m.ChatId, m.Id }).OnDelete(DeleteBehavior.Restrict);
    }
}

// Shared by the migration and isolated EnsureCreated test fixtures.
public static class AssistantSearchSql
{
    public const string Functions = """
        CREATE OR REPLACE FUNCTION public.pulse_ai_normalize(document text) RETURNS text
        LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$ SELECT lower(translate(coalesce(document,''), 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ', 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя')) $$;
        CREATE OR REPLACE FUNCTION public.pulse_ai_query(query text) RETURNS tsquery
        LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$ SELECT plainto_tsquery('russian', public.pulse_ai_normalize(query)) || plainto_tsquery('russian', replace(public.pulse_ai_normalize(query), 'замена', 'заменены')) $$;
        CREATE OR REPLACE FUNCTION public.pulse_ai_vector(document text) RETURNS tsvector
        LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$ SELECT to_tsvector('russian', public.pulse_ai_normalize(document)) $$;
        CREATE OR REPLACE FUNCTION public.pulse_ai_matches(document text, query text) RETURNS boolean
        LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$ SELECT public.pulse_ai_vector(document) @@ public.pulse_ai_query(query) $$;
        CREATE OR REPLACE FUNCTION public.pulse_ai_rank(document text, query text) RETURNS real
        LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$ SELECT ts_rank(public.pulse_ai_vector(document), public.pulse_ai_query(query)) $$;
        """;
    public const string Indexes = """
        CREATE INDEX "IX_Clients_AiText" ON "Clients" USING gin (public.pulse_ai_vector("Name" || ' ' || "Address" || ' ' || coalesce("AdditionalInfo",'')));
        CREATE INDEX "IX_Requests_AiText" ON "Requests" USING gin (public.pulse_ai_vector("ReasonRequest" || ' ' || "NecessaryFunds" || ' ' || "InternalInfo"));
        CREATE INDEX "IX_Experiences_AiText" ON "Experiences" USING gin (public.pulse_ai_vector("DoneWork" || ' ' || "UsedMaterials" || ' ' || "WorkPlan" || ' ' || "RemainWork"));
        CREATE INDEX "IX_Reports_AiText" ON "Reports" USING gin (public.pulse_ai_vector("DoneWork" || ' ' || "UsedMaterials" || ' ' || "RemainWork" || ' ' || coalesce("ManagerComment",'')));
        """;
}
