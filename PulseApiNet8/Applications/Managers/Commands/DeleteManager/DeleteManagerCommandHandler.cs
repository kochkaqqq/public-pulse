using Application.Accounts;
using MediatR;
namespace Application.Managers.Commands.DeleteManager;
public class DeleteManagerCommandHandler(AccountService accounts) : IRequestHandler<DeleteManagerCommand, Unit>
{
    public async Task<Unit> Handle(DeleteManagerCommand request, CancellationToken ct)
    {
        await accounts.ArchiveAsync("manager", request.Id, ct);
        return Unit.Value;
    }
}
