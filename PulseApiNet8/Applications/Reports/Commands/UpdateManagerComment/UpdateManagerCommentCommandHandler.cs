using Application.Exceptions;
using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Reports.Commands.UpdateManagerComment
{
	public class UpdateManagerCommentCommandHandler : IRequestHandler<UpdateManagerCommentCommand>
	{
		private readonly IDbContext _dbContext;

		public UpdateManagerCommentCommandHandler(IDbContext dbContext)
		{
			_dbContext = dbContext;
		}

		public async Task Handle(UpdateManagerCommentCommand request, CancellationToken cancellationToken)
		{
			var report = await _dbContext.Reports.FirstOrDefaultAsync(r => r.ReportId == request.ReportId, cancellationToken);

			if (report == null)
				throw new NotFoundException(nameof(Report), request.ReportId.ToString());

			report.ManagerComment = request.ManagerComment;

			await _dbContext.SaveChangesAsync(cancellationToken);
		}
	}
}
