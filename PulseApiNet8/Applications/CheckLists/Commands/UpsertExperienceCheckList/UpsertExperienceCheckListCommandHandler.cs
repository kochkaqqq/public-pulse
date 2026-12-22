using Application.Exceptions;
using Application.Interfaces;
using Domain;
using Domain.enums;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.CheckLists.Commands.UpsertExperienceCheckList
{
    public class UpsertExperienceCheckListCommandHandler : IRequestHandler<UpsertExperienceCheckListCommand, ExperienceCheckList>
    {
        private readonly IDbContext _dbContext;

        public UpsertExperienceCheckListCommandHandler(IDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<ExperienceCheckList> Handle(UpsertExperienceCheckListCommand request, CancellationToken cancellationToken)
        {
            var experience = await _dbContext.Experiences
                .FirstOrDefaultAsync(e => e.ExperienceId == request.ExperienceId, cancellationToken)
                    ?? throw new NotFoundException(nameof(Experience), request.ExperienceId.ToString());

            if (request.IsWorker && experience.ReportState == ReportState.Approved)
                throw new NoAccessException("Чек-лист заблокирован, так как отчёт уже принят");

            var entity = await _dbContext.ExperienceCheckLists
                .Include(c => c.Items)
                .FirstOrDefaultAsync(c => c.ExperienceId == request.ExperienceId, cancellationToken);

            if (entity == null)
            {
                entity = new ExperienceCheckList
                {
                    Experience = experience,
                    EquipmentWorkedCount = Math.Max(0, request.EquipmentWorkedCount),
                    EquipmentNames = request.EquipmentNames ?? new(),
                    Items = new()
                };
                await _dbContext.ExperienceCheckLists.AddAsync(entity, cancellationToken);
            }
            else
            {
                entity.EquipmentWorkedCount = Math.Max(0, request.EquipmentWorkedCount);
                entity.EquipmentNames = request.EquipmentNames ?? new();
            }

            var incomingIds = request.Items.Where(i => i.Id.HasValue).Select(i => i.Id!.Value).ToHashSet();
            entity.Items.RemoveAll(i => !incomingIds.Contains(i.CheckListItemId));

            foreach (var item in request.Items)
            {
                var existing = item.Id.HasValue
                    ? entity.Items.FirstOrDefault(i => i.CheckListItemId == item.Id.Value)
                    : null;

                if (existing != null)
                {
                    existing.Name = item.Name;
                    existing.ValueType = item.ValueType;
                    existing.Value = item.Value;
                    existing.Notes = item.Notes;
                    existing.EquipmentValues = item.EquipmentValues ?? new();
                }
                else
                {
                    entity.Items.Add(new ExperienceCheckListItem
                    {
                        Name = item.Name,
                        ValueType = item.ValueType,
                        Value = item.Value,
                        Notes = item.Notes,
                        EquipmentValues = item.EquipmentValues ?? new()
                    });
                }
            }

            if (request.IsWorker)
            {
                experience.ReportState = ReportState.NotChecked;
            }

            await _dbContext.SaveChangesAsync(cancellationToken);

            return entity;
        }
    }
}