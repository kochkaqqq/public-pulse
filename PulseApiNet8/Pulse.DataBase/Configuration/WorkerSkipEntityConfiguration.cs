using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Pulse.DataBase.Configuration
{
    public class WorkerSkipEntityConfiguration : IEntityTypeConfiguration<WorkerSkip>
    {
        public void Configure(EntityTypeBuilder<WorkerSkip> builder)
        {
            builder.HasKey(ws => new { ws.WorkerId, ws.DateTime });
        }
    }
}
