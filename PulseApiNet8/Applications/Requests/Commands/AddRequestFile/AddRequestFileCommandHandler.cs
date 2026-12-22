using Application.Converters;
using Application.Exceptions;
using Application.Interfaces;
using Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace Application.Requests.Commands.AddRequestFile
{
	public class AddRequestFileCommandHandler : IRequestHandler<AddRequestFileCommand, Document>
	{
		private readonly IDbContext _dbContext;

		public AddRequestFileCommandHandler(IDbContext dbContext)
		{
			_dbContext = dbContext;
		}

		public async Task<Document> Handle(AddRequestFileCommand request, CancellationToken cancellationToken)
		{
			var req = await _dbContext.Requests.Include(r => r.Files).Include(r => r.Attachments).FirstOrDefaultAsync(r => r.RequestId == request.RequestId, cancellationToken)
				?? throw new NotFoundException(nameof(Request), request.RequestId.ToString());

			var document = new Document()
			{
				Title = request.Title,
				Extension = request.Extension,
				FileLink = request.FileLink,
			};

			if (request.IsAttachment)
				req.Attachments.Add(document);
			else
				(req.Files ??= new List<Document>()).Add(document);
			await _dbContext.SaveChangesAsync(cancellationToken);
			return document;
		}
	}
}
