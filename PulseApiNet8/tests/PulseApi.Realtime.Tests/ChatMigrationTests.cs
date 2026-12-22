using Application.Chats;
using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Xunit;

namespace PulseApi.Realtime.Tests;

public class ChatMigrationTests(RealtimeFixture fixture) : IClassFixture<RealtimeFixture>
{
    [Fact]
    public async Task Migration_adds_chat_schema_without_changing_existing_accounts()
    {
        await using var db = fixture.Open();
        var a = new Admin { Login = Guid.NewGuid().ToString("N") }; db.Admins.Add(a); await db.SaveChangesAsync();
        var migration = new Pulse.DataBase.Migrations.AddUserChats();
        var sql = db.GetService<IMigrationsSqlGenerator>();
        var assistant = new Pulse.DataBase.Migrations.AddAiAssistant();
        await using (var transaction = await db.Database.BeginTransactionAsync())
        {
            // The fixture starts with the current model: remove only new tables to emulate the preceding schema.
            foreach (var command in sql.Generate(assistant.DownOperations, db.Model)) await db.Database.ExecuteSqlRawAsync(command.CommandText);
            foreach (var command in sql.Generate(migration.DownOperations, db.Model)) await db.Database.ExecuteSqlRawAsync(command.CommandText);
            foreach (var command in sql.Generate(migration.UpOperations, db.Model)) await db.Database.ExecuteSqlRawAsync(command.CommandText);
            foreach (var command in sql.Generate(assistant.UpOperations, db.Model)) await db.Database.ExecuteSqlRawAsync(command.CommandText);
            await transaction.CommitAsync();
        }
        Assert.True(await db.Admins.AnyAsync(x => x.AdminId == a.AdminId));
        var chat = new Domain.Chats.Chat { Kind = "general" }; db.Chats.Add(chat); await db.SaveChangesAsync();
        Assert.True(await db.Chats.AnyAsync(x => x.Id == chat.Id));
    }
}
