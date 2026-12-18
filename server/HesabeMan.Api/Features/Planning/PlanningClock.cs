using System.Globalization;

namespace HesabeMan.Api.Features.Planning;

public static class PlanningClock
{
    public static readonly TimeZoneInfo Iran = TimeZoneInfo.FindSystemTimeZoneById("Asia/Tehran");
    public static DateTime IranNow => TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, Iran);
    public static DateTime ToUtc(DateOnly date, TimeOnly time) =>
        TimeZoneInfo.ConvertTimeToUtc(date.ToDateTime(time, DateTimeKind.Unspecified), Iran);
    public static string Format(DateOnly date, string time)
    {
        var value = date.ToDateTime(TimeOnly.MinValue);
        var calendar = new PersianCalendar();
        return $"{calendar.GetYear(value):0000}/{calendar.GetMonth(value):00}/{calendar.GetDayOfMonth(value):00} ساعت {time} (تهران)";
    }
}
