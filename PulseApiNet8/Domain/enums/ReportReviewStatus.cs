using System.Text.Json.Serialization;

namespace Domain.enums
{
    [JsonConverter(typeof(JsonStringEnumConverter))]
    public enum ReportReviewStatus
    {
        Approved,
        Revision
    }
}
