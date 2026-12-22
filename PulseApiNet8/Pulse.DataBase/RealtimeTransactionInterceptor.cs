using System.Data.Common;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace Office.DataBase;

// Observing the transaction itself covers every command handler, rather than
// relying on each writer remembering to flush its notifications after commit.
internal sealed class RealtimeTransactionInterceptor : DbTransactionInterceptor
{
    public static readonly RealtimeTransactionInterceptor Instance = new();

    public override Task TransactionCommittedAsync(DbTransaction transaction, TransactionEndEventData eventData,
        CancellationToken cancellationToken = default)
        => eventData.Context is ApplicationContext db
            ? db.PublishTransactionChangesAsync(eventData.TransactionId)
            : Task.CompletedTask;

    public override void TransactionCommitted(DbTransaction transaction, TransactionEndEventData eventData)
    {
        if (eventData.Context is ApplicationContext db)
            db.PublishTransactionChangesAsync(eventData.TransactionId).GetAwaiter().GetResult();
    }

    public override Task TransactionRolledBackAsync(DbTransaction transaction, TransactionEndEventData eventData,
        CancellationToken cancellationToken = default)
    {
        TransactionRolledBack(transaction, eventData);
        return Task.CompletedTask;
    }

    public override void TransactionRolledBack(DbTransaction transaction, TransactionEndEventData eventData)
    {
        if (eventData.Context is ApplicationContext db) db.DiscardTransactionChanges(eventData.TransactionId);
    }

    public override Task TransactionFailedAsync(DbTransaction transaction, TransactionErrorEventData eventData,
        CancellationToken cancellationToken = default)
    {
        TransactionFailed(transaction, eventData);
        return Task.CompletedTask;
    }

    public override void TransactionFailed(DbTransaction transaction, TransactionErrorEventData eventData)
    {
        if (eventData.Context is ApplicationContext db) db.DiscardTransactionChanges(eventData.TransactionId);
    }
}
