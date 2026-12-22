using Application.Accounts;
using MediatR;
namespace Application.Workers.Commands.DeleteWorker;
public class DeleteWorkerCommandHandler(AccountService accounts) : IRequestHandler<DeleteWorkerCommand, Unit>
{
    public async Task<Unit> Handle(DeleteWorkerCommand request, CancellationToken ct)
    {
        await accounts.ArchiveAsync("worker", request.Id, ct);
        return Unit.Value;
    }
}
