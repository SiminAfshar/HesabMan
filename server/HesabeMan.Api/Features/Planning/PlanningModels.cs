using HesabeMan.Api.Features.Auth;
using HesabeMan.Api.Features.Transactions;

namespace HesabeMan.Api.Features.Planning;

public enum CalendarKind { Note = 0, Income = 1, Expense = 2 }
public enum MailState { Off = 0, Pending = 1, Sending = 2, Sent = 3, Failed = 4, Cancelled = 5 }

public sealed class CalendarEntry
{
    public int Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public ApplicationUser User { get; set; } = null!;
    public string Title { get; set; } = string.Empty;
    public string? Note { get; set; }
    public CalendarKind Kind { get; set; }
    public decimal? Amount { get; set; }
    public DateOnly Date { get; set; }
    public string Time { get; set; } = "09:00";
    public DateTime OccursAtUtc { get; set; }
    public int? ReminderMinutes { get; set; }
    public DateTime? RemindAtUtc { get; set; }
    public DateTime? RemindedAtUtc { get; set; }
    public bool AutoPost { get; set; }
    public bool IsDone { get; set; }
    public DateTime? CancelledAtUtc { get; set; }
    public int Revision { get; set; } = 1;
    public Guid RequestId { get; set; }
    public int? PostedTransactionId { get; set; }
    public Transaction? PostedTransaction { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public byte[] RowVersion { get; set; } = [];
}

public sealed class NotificationSetting
{
    public string UserId { get; set; } = string.Empty;
    public ApplicationUser User { get; set; } = null!;
    public bool EmailEnabled { get; set; }
    public bool CalendarEmails { get; set; } = true;
    public bool InstallmentEmails { get; set; } = true;
    public bool FinancialEmails { get; set; } = true;
    public string? VerifiedEmail { get; set; }
    public string? VerificationEmail { get; set; }
    public string? VerificationHash { get; set; }
    public string? VerificationNonce { get; set; }
    public DateTime? VerificationExpiresUtc { get; set; }
    public int VerificationAttempts { get; set; }
    public DateTime? LastVerificationUtc { get; set; }
}

public sealed class AppNotification
{
    public long Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public ApplicationUser User { get; set; } = null!;
    public string DedupKey { get; set; } = string.Empty;
    public string Kind { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Body { get; set; } = string.Empty;
    public int? CalendarEntryId { get; set; }
    public int? InstallmentId { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? ReadAtUtc { get; set; }
    public MailState EmailState { get; set; }
    public string? EmailTo { get; set; }
    public int Attempts { get; set; }
    public DateTime? NextAttemptUtc { get; set; }
    public DateTime? LeaseUntilUtc { get; set; }
    public Guid? LeaseToken { get; set; }
    public DateTime? SentAtUtc { get; set; }
}
