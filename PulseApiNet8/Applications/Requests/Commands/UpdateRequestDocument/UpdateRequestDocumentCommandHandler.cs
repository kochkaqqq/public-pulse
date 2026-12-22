using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Application.Exceptions;
using Application.Converters;

namespace Application.Requests.Commands.UpdateRequestDocument
{
	public class UpdateRequestDocumentCommandHandler : IRequestHandler<UpdateRequestDocumentCommand, Request>
	{
		private readonly IDbContext _dbContext;

		public UpdateRequestDocumentCommandHandler(IDbContext dbContext)
		{
			_dbContext = dbContext;
		}

		public async Task<Request> Handle(UpdateRequestDocumentCommand request, CancellationToken cancellationToken)
		{
			var doc = new Document()
			{
				Title = request.Title,
				Extension = request.Extension,
				FileLink = request.FileLink
			};

			var req = await _dbContext.Requests
				.Include(r => r.Client)
				.Include(r => r.Manager)
				.Include(r => r.Document)
				.Include(r => r.Files)
				.Include(r => r.Attachments)
				.FirstOrDefaultAsync(r => r.RequestId == request.RequestId, cancellationToken) ?? 
				throw new NotFoundException(nameof(Request), request.RequestId.ToString());

			req.Document = doc;

			await _dbContext.SaveChangesAsync(cancellationToken);

			return req;
		}
	}
}
