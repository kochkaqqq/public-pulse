using Application.Exceptions;
using Application.Interfaces;
using Domain;
using Domain.enums;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace Application.Reports.Commands.UpdateReport
{
    public class UpdateReportCommandHadler : IRequestHandler<UpdateReportCommand, Report>
    {
        private static readonly TimeZoneInfo SchedulingTimeZone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Yekaterinburg");
        private readonly IDbContext _dbContext;
        private readonly TimeProvider _clock;

        public UpdateReportCommandHadler(IDbContext dbContext, TimeProvider clock)
        {
            _dbContext = dbContext;
            _clock = clock;
        }

        public async Task<Report> Handle(UpdateReportCommand command, CancellationToken cancellationToken)
        {
            var today = TimeZoneInfo.ConvertTime(_clock.GetUtcNow(), SchedulingTimeZone).Date;
            await using var transaction = await _dbContext.Database.BeginTransactionAsync(cancellationToken);

            try
            {
                if (command.Id == 0)
                {
                    var experience = await _dbContext.Experiences
                        .Include(e => e.Request)
                        .Include(e => e.Workers)
                        .FirstOrDefaultAsync(e => e.ExperienceId == command.ExperienceId, cancellationToken)
                        ?? throw new NotFoundException(nameof(Experience), command.ExperienceId.ToString());

                    if (command.IsWorker && experience.ReportState == ReportState.Approved)
                        throw new NoAccessException("Отчёт уже принят и заблокирован для редактирования сотрудником");

                    var worker = experience.Workers.FirstOrDefault(w => !w.IsArchive)
                        ?? throw new InvalidOperationException("К выезду не прикреплены сотрудники");

                    var entity = new Report
                    {
                        Experience = experience,
                        Worker = worker,
                        Date = command.UpdateOn,
                        StartTime = command.StartTime,
                        EndTime = command.EndTime,
                        UsedMaterials = command.UsedMaterials ?? string.Empty,
                        DoneWork = command.DoneWork ?? string.Empty,
                        IsWorkDone = command.IsWorkDone ?? false,
                        RemainWork = command.RemainWork ?? string.Empty,
                        FutureEquipment = command.FutureEquipment ?? string.Empty,
                        IsWorkplaceClean = command.IsWorkplaceClean ?? false,
                        IsWorkAccept = command.IsWorkAccept ?? false,
                        ManagerComment = command.ManagerComment,
                        UpdateOn = command.UpdateOn,
                        Status = ReportStatus.Filled,
                        MediaFiles = command.Files?
                            .Select(file => new MediaFile
                            {
                                Description = file.Description,
                                MimeType = file.MimeType,
                                FileLink = file.FileLink,
                                Name = file.FileLink,
                            }).ToList() ?? new(),
                        MediaIds = Array.Empty<string>(),
                    };

                    await _dbContext.Reports.AddAsync(entity, cancellationToken);
                    CreateFollowUpIfEligible(entity, previousRemainWork: null, today);

                    if (experience.ReportState == ReportState.None && command.IsNotUpdateExperienceReportStatus != true)
                        experience.ReportState = ReportState.NotChecked;

                    await _dbContext.SaveChangesAsync(cancellationToken);
                    await transaction.CommitAsync(cancellationToken);

                    return entity;
                }

                // Read the report in a separate statement after acquiring its row lock,
                // so a concurrent save's committed changes are visible.
                var lockedReportId = await _dbContext.Reports
                    .FromSqlInterpolated($"""SELECT * FROM public."Reports" WHERE "ReportId" = {command.Id} FOR UPDATE""")
                    .Select(report => report.ReportId)
                    .SingleOrDefaultAsync(cancellationToken);
                if (lockedReportId == 0)
                    throw new NotFoundException(nameof(Report), command.Id.ToString());

                var entity2 = await _dbContext.Reports.Include(r => r.MediaFiles)
                    .Include(r => r.Experience)
                    .Include(r => r.Experience.Request)
                    .Include(r => r.Experience.Workers)
                    .Include(r => r.Experience.WorkerReportInfos)
                    .FirstOrDefaultAsync(r => r.ReportId == command.Id, cancellationToken) ??
                    throw new NotFoundException(nameof(Report), command.Id.ToString());

                if (command.IsWorker && entity2.Experience.ReportState == ReportState.Approved)
                    throw new NoAccessException("Отчёт уже принят и заблокирован для редактирования сотрудником");

                if (command.StartTime != null)
                    entity2.StartTime = command.StartTime.Value;

                if (command.EndTime != null)
                    entity2.EndTime = command.EndTime.Value;

                if (!string.IsNullOrEmpty(command.UsedMaterials))
                    entity2.UsedMaterials = command.UsedMaterials;

                if (!string.IsNullOrEmpty(command.DoneWork))
                    entity2.DoneWork = command.DoneWork;

                if (command.IsWorkDone != null)
                    entity2.IsWorkDone = command.IsWorkDone.Value;

                if (command.RemainWork != null)
                {
                    var previousRemainWork = entity2.RemainWork;
                    entity2.RemainWork = command.RemainWork;
                    CreateFollowUpIfEligible(entity2, previousRemainWork, today);
                }

                if (command.FutureEquipment != null)
                    entity2.FutureEquipment = command.FutureEquipment;

                if (command.IsWorkplaceClean != null)
                    entity2.IsWorkplaceClean = command.IsWorkplaceClean.Value;

                if (command.IsWorkAccept != null)
                    entity2.IsWorkAccept = command.IsWorkAccept.Value;

                if (!string.IsNullOrEmpty(command.ManagerComment))
                    entity2.ManagerComment = command.ManagerComment;

                if (command.FilesToRemove != null)
                {
                    foreach (var file in command.FilesToRemove)
                    {
                        var curMediaFile = entity2.MediaFiles.FirstOrDefault(f => f.Name == file);
                        if (curMediaFile != null)
                        {
                            command.OutRemovedS3Keys.Add(curMediaFile.FileLink);
                            entity2.MediaFiles.Remove(curMediaFile);
                        }
                    }
                }

                if (command.Files != null)
                {
                    foreach (var file in command.Files)
                    {
                        if (entity2.MediaFiles.Any(f => f.Name == file.FileLink))
                            continue;

                        entity2.MediaFiles.Add(new MediaFile
                        {
                            Description = file.Description,
                            MimeType = file.MimeType,
                            FileLink = file.FileLink,
                            Name = file.FileLink,
                        });
                    }
                }

                if (command.UpdateMediaFiles != null)
                {
                    foreach (var file in command.UpdateMediaFiles)
                    {
                        var dbMediaFile = entity2.MediaFiles.FirstOrDefault(mf => mf.Name == file.Name || mf.FileLink == file.Name);
                        if (dbMediaFile == null)
                            continue;
                        dbMediaFile.Description = file.Description;
                    }
                }

                entity2.UpdateOn = command.UpdateOn;
                entity2.Status = ReportStatus.Filled;

                if (command.IsWorker && (command.IsNotUpdateExperienceReportStatus == null || command.IsNotUpdateExperienceReportStatus == false))
                    entity2.Experience.ReportState = ReportState.NotChecked;

                await _dbContext.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);

                return entity2;
            }
            catch
            {
                await transaction.RollbackAsync(cancellationToken);
                throw;
            }
        }

        private void CreateFollowUpIfEligible(Report report, string? previousRemainWork, DateTime today)
        {
            var source = report.Experience;
            if (report.FollowUpExperienceCreated || source.Date.Date != today ||
                !string.IsNullOrWhiteSpace(previousRemainWork) || string.IsNullOrWhiteSpace(report.RemainWork))
                return;

            _dbContext.Experiences.Add(new Experience
            {
                Request = source.Request,
                Date = GetNextWorkingDay(today),
                Garant = source.Garant,
                IsSubcontractWork = source.IsSubcontractWork,
                WorkPlan = report.RemainWork,
                DifficultyType = source.DifficultyType,
                Workers = source.Workers.ToList(),
            });
            report.FollowUpExperienceCreated = true;
        }

		private static DateTime GetNextWorkingDay(DateTime date)
		{
			DateTime nextDay = date.AddDays(1);

			while (nextDay.DayOfWeek == DayOfWeek.Saturday ||
				   nextDay.DayOfWeek == DayOfWeek.Sunday)
			{
				nextDay = nextDay.AddDays(1);
			}

			return nextDay;
		}
	}
}
