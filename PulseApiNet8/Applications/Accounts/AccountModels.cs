using MediatR;

namespace Application.Accounts;

public class AccountDto
{
    public string Type { get; init; } = "";
    public int Id { get; init; }
    public string Name { get; init; } = "";
    public string Description { get; init; } = "";
    public bool IsArchive { get; init; }
    public int? AdminId { get; init; }
    public string? Login { get; init; }
    public bool? IsActive { get; init; }
    public int? ShiftSalary { get; init; }
    public int? HourSalary { get; init; }
    public bool IsProtected { get; init; }
}
public record AccountPage(IReadOnlyList<AccountDto> Items, int TotalCount);
public record LinkCandidate(int AdminId, string Login);
public record GetAccountsQuery(string Type = "all", string Status = "active", string? Search = null,
    int Page = 1, int PageSize = 25) : IRequest<AccountPage>;
public record GetAccountQuery(string Type, int Id) : IRequest<AccountDto>;
public record GetLinkCandidatesQuery : IRequest<IReadOnlyList<LinkCandidate>>;
public record CreateManagerCredentialsCommand(int Id, string Login, string Password) : IRequest<AccountDto>;
public record UpdateManagerCredentialsCommand(int Id, string Login, string? Password) : IRequest<AccountDto>;
public record LinkManagerAccountCommand(int Id, int AdminId) : IRequest<AccountDto>;

public class AccountRequestHandlers(AccountService service) :
    IRequestHandler<GetAccountsQuery, AccountPage>, IRequestHandler<GetAccountQuery, AccountDto>,
    IRequestHandler<GetLinkCandidatesQuery, IReadOnlyList<LinkCandidate>>,
    IRequestHandler<CreateManagerCredentialsCommand, AccountDto>,
    IRequestHandler<UpdateManagerCredentialsCommand, AccountDto>, IRequestHandler<LinkManagerAccountCommand, AccountDto>
{
    public Task<AccountPage> Handle(GetAccountsQuery r, CancellationToken ct) => service.ListAsync(r, ct);
    public Task<AccountDto> Handle(GetAccountQuery r, CancellationToken ct) => service.GetAsync(r.Type, r.Id, ct);
    public Task<IReadOnlyList<LinkCandidate>> Handle(GetLinkCandidatesQuery r, CancellationToken ct) => service.CandidatesAsync(ct);
    public Task<AccountDto> Handle(CreateManagerCredentialsCommand r, CancellationToken ct) => service.CreateCredentialsAsync(r.Id, r.Login, r.Password, ct);
    public Task<AccountDto> Handle(UpdateManagerCredentialsCommand r, CancellationToken ct) => service.UpdateCredentialsAsync(r.Id, r.Login, r.Password, ct);
    public Task<AccountDto> Handle(LinkManagerAccountCommand r, CancellationToken ct) => service.LinkAsync(r.Id, r.AdminId, ct);
}
