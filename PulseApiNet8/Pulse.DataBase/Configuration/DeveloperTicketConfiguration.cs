using Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Office.DataBase.Configuration;

public sealed class DeveloperTicketConfiguration : IEntityTypeConfiguration<DeveloperTicket>
{
    public void Configure(EntityTypeBuilder<DeveloperTicket> builder)
    {
        builder.ToTable("DeveloperTickets", table =>
        {
            table.HasCheckConstraint("CK_DeveloperTickets_Status", """ "Status" IN ('open', 'waitingApprove', 'Archive') """);
            table.HasCheckConstraint("CK_DeveloperTickets_Priority", """ "Priority" IN ('urgent', 'moderate', 'planned') """);
        });
        builder.Property(ticket => ticket.Status)
            .HasConversion(status => DeveloperTicket.StatusValue(status), value => Enum.Parse<DeveloperTicketStatus>(value, true));
        builder.Property(ticket => ticket.Priority)
            .HasConversion(priority => DeveloperTicket.PriorityValue(priority), value => Enum.Parse<DeveloperTicketPriority>(value, true));
    }
}
