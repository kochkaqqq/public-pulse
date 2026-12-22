namespace Domain.DTO.Realtime
{
    public class EntityChangeEvent
    {
        public string EntityType { get; set; } = string.Empty;
        public string Action { get; set; } = string.Empty;
        public int? EntityId { get; set; }
        public string? Date { get; set; }
        public int? ClientId { get; set; }
        public int? RequestId { get; set; }
        public int? WorkerId { get; set; }
        public string? InitiatorConnectionId { get; set; }
    }
}
