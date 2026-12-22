using Application.Exceptions;
using Application.Requests.Commands.AddRequestFile;
using Application.Requests.Commands.RemoveRequestFile;
using Application.Requests.Commands.UpdateRequest;
using Application.Requests.Queries.GetRequestDetails;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Migrations;
using Xunit;

namespace PulseApi.Accounts.Tests;

public class RequestAttachmentsTests(AccountFixture fixture) : IClassFixture<AccountFixture>
{
    [Fact]
    public async Task Attachments_are_persisted_separately_and_survive_request_updates()
    {
        var ids = await fixture.Scenario();
        await using var db = fixture.OpenDb();
        var add = new AddRequestFileCommandHandler(db);
        var spec = await add.Handle(new() { RequestId = ids.Request, Title = "spec", FileLink = "spec.pdf" }, default);
        var attachment = await add.Handle(new() { RequestId = ids.Request, Title = "attachment", FileLink = "attachment.pdf", IsAttachment = true }, default);
        db.ChangeTracker.Clear();

        var details = await new GetRequestDetailsQueryHandler(db).Handle(new() { RequestId = ids.Request }, default);
        Assert.Equal(spec.DocumentId, Assert.Single(details.Files!).DocumentId);
        Assert.Equal(attachment.DocumentId, Assert.Single(details.Attachments).DocumentId);
        var updated = await new UpdateRequestCommandHandler(db).Handle(new() { Id = ids.Request, InternalInfo = "updated" }, default);
        Assert.Equal(attachment.DocumentId, Assert.Single(updated.Attachments).DocumentId);

        var remove = new RemoveRequestFileCommandHandler(db);
        await Assert.ThrowsAsync<NotFoundException>(() => remove.Handle(new() { RequestId = ids.Request, DocumentId = spec.DocumentId, IsAttachment = true }, default));
        await remove.Handle(new() { RequestId = ids.Request, DocumentId = attachment.DocumentId, IsAttachment = true }, default);
        db.ChangeTracker.Clear();
        details = await new GetRequestDetailsQueryHandler(db).Handle(new() { RequestId = ids.Request }, default);
        Assert.Empty(details.Attachments);
        Assert.Equal(spec.DocumentId, Assert.Single(details.Files!).DocumentId);
    }

}

public class RequestAttachmentModelTests
{
    [Fact]
    public void Migration_snapshot_matches_current_model()
    {
        AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);
        using var db = new Office.DataBase.ApplicationContext(
            new DbContextOptionsBuilder<Office.DataBase.ApplicationContext>()
                .UseNpgsql("Host=localhost;Database=model_test").Options);
        var snapshot = db.GetService<IMigrationsAssembly>().ModelSnapshot!.Model;
        var initialized = db.GetService<IModelRuntimeInitializer>().Initialize(snapshot, designTime: true);
        var model = db.GetService<IDesignTimeModel>().Model;
        Assert.Empty(db.GetService<IMigrationsModelDiffer>().GetDifferences(initialized.GetRelationalModel(), model.GetRelationalModel()));
    }
}
