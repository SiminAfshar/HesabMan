using HesabeMan.Api.Data;
using HesabeMan.Api.Features.Transactions;
using Microsoft.EntityFrameworkCore;

namespace HesabeMan.Api.Features.Planning;

public sealed class PlanningEngine(AppDbContext db, EmailSender sender, ILogger<PlanningEngine> logger)
{
    public async Task QueueAsync(string userId, string key, string kind, string title, string body,
        CancellationToken ct, int? calendarId = null, int? installmentId = null)
    {
        var settings = await db.NotificationSettings.AsNoTracking().SingleOrDefaultAsync(x => x.UserId == userId, ct);
        var email = await db.Users.Where(x => x.Id == userId).Select(x => x.Email).SingleAsync(ct);
        var allowed = settings is not null && Allows(settings, kind) && Verified(settings, email);
        db.AppNotifications.Add(new AppNotification
        {
            UserId = userId, DedupKey = key, Kind = kind, Title = title, Body = body,
            CalendarEntryId = calendarId, InstallmentId = installmentId,
            EmailState = allowed ? MailState.Pending : MailState.Off,
            EmailTo = allowed ? email : null, NextAttemptUtc = allowed ? DateTime.UtcNow : null
        });
    }

    public static bool Verified(NotificationSetting settings, string? email) =>
        !string.IsNullOrWhiteSpace(email) && string.Equals(settings.VerifiedEmail, email, StringComparison.OrdinalIgnoreCase);
    public static bool Allows(NotificationSetting settings, string kind) => settings.EmailEnabled && (kind switch
    {
        "calendar" => settings.CalendarEmails,
        "installment" => settings.InstallmentEmails,
        "financial" => settings.FinancialEmails,
        "test" => true,
        _ => false
    });

    public async Task ProcessCalendarAsync(CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var ids = await db.CalendarEntries.AsNoTracking().Where(x => x.CancelledAtUtc == null && !x.IsDone &&
            ((x.RemindAtUtc != null && x.RemindAtUtc <= now && x.RemindedAtUtc == null) ||
             (x.AutoPost && x.PostedTransactionId == null && x.OccursAtUtc <= now)))
            .OrderBy(x => x.OccursAtUtc).ThenBy(x => x.Id).Select(x => x.Id).Take(100).ToListAsync(ct);
        foreach (var id in ids)
        {
            db.ChangeTracker.Clear();
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            var row = await db.CalendarEntries.FromSqlInterpolated($"SELECT * FROM [dbo].[CalendarEntries] WITH (UPDLOCK,HOLDLOCK) WHERE [Id]={id}").SingleAsync(ct);
            if (row.CancelledAtUtc != null || row.IsDone) continue;
            var postedNow = row.AutoPost && row.PostedTransactionId == null && row.OccursAtUtc <= now;
            if (postedNow)
            {
                var payment = new Transaction { UserId = row.UserId, Title = row.Title, Amount = row.Amount!.Value,
                    Type = row.Kind == CalendarKind.Income ? TransactionType.Income : TransactionType.Expense,
                    Date = row.Date, Description = row.Note is { Length: > 1000 } ? row.Note[..1000] : row.Note };
                // Same database transaction as the CalendarEntry link: restart/retry cannot create a second posting.
                db.Transactions.Add(payment);
                row.PostedTransaction = payment;
                row.IsDone = true;
                var body = $"{row.Title}\n{row.Amount:N0} تومان\n{PlanningClock.Format(row.Date, row.Time)}\nاین مورد خودکار در درآمد و هزینه ثبت شد.";
                await QueueAsync(row.UserId, $"calendar:{row.Id}:posted", "financial", "ثبت خودکار در حساب‌من", body, ct);
            }
            if (row.RemindAtUtc <= now && row.RemindedAtUtc == null)
            {
                row.RemindedAtUtc = now;
                if (!postedNow)
                    await QueueAsync(row.UserId, $"calendar:{row.Id}:reminder:{row.Revision}", "calendar", "یادآوری: " + row.Title,
                        row.Title + "\n" + PlanningClock.Format(row.Date, row.Time) + (row.Note == null ? "" : "\n" + row.Note), ct, row.Id);
            }
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }
    }

    public async Task ProcessInstallmentsAsync(CancellationToken ct)
    {
        var today = DateOnly.FromDateTime(PlanningClock.IranNow);
        var ids = await db.Installments.AsNoTracking().Where(x => x.PaidAtUtc == null && x.DueDate <= today &&
            !db.AppNotifications.Any(n => n.UserId == x.UserId && n.InstallmentId == x.Id && n.Kind == "installment"))
            .OrderBy(x => x.DueDate).ThenBy(x => x.Id).Select(x => x.Id).Take(100).ToListAsync(ct);
        foreach (var id in ids)
        {
            db.ChangeTracker.Clear();
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            var row = await db.Installments.FromSqlInterpolated($"SELECT * FROM [dbo].[Installments] WITH (UPDLOCK,HOLDLOCK) WHERE [Id]={id}").SingleOrDefaultAsync(ct);
            if (row is null || row.PaidAtUtc != null || await db.AppNotifications.AnyAsync(x => x.UserId == row.UserId && x.DedupKey == $"installment:{id}:due", ct)) continue;
            await QueueAsync(row.UserId, $"installment:{id}:due", "installment", "سررسید قسط: " + row.Title,
                $"قسط {row.Title}\n{row.Amount:N0} تومان\nسررسید: {PlanningClock.Format(row.DueDate, "00:00")}\nهنوز پرداخت آن در حساب‌من ثبت نشده است.", ct, installmentId: id);
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }
    }

    public async Task DeliverAsync(CancellationToken ct)
    {
        if (!sender.IsConfigured) return; // Keep pending mail durable until SMTP is configured.
        for (var batch = 0; batch < 20 && !ct.IsCancellationRequested; batch++)
        {
            db.ChangeTracker.Clear();
            var now = DateTime.UtcNow;
            var row = await db.AppNotifications.AsNoTracking().Where(x =>
                (x.EmailState == MailState.Pending && x.NextAttemptUtc <= now) ||
                (x.EmailState == MailState.Sending && x.LeaseUntilUtc <= now))
                .OrderBy(x => x.Id).FirstOrDefaultAsync(ct);
            if (row is null) return;
            var token = Guid.NewGuid();
            var claimed = await db.AppNotifications.Where(x => x.Id == row.Id &&
                ((x.EmailState == MailState.Pending && x.NextAttemptUtc <= now) || (x.EmailState == MailState.Sending && x.LeaseUntilUtc <= now)))
                .ExecuteUpdateAsync(set => set.SetProperty(x => x.EmailState, MailState.Sending)
                    .SetProperty(x => x.LeaseToken, (Guid?)token).SetProperty(x => x.LeaseUntilUtc, now.AddMinutes(5))
                    .SetProperty(x => x.Attempts, x => x.Attempts + 1), ct);
            if (claimed == 0) continue;
            if (!await StillAllowedAsync(row, ct))
            {
                await db.AppNotifications.Where(x => x.Id == row.Id && x.LeaseToken == token)
                    .ExecuteUpdateAsync(set => set.SetProperty(x => x.EmailState, MailState.Cancelled)
                        .SetProperty(x => x.Body, row.Kind == "verification" ? "کد منقضی یا لغو شد." : row.Body), ct);
                continue;
            }
            try
            {
                await sender.SendAsync(row, ct);
                await db.AppNotifications.Where(x => x.Id == row.Id && x.LeaseToken == token)
                    .ExecuteUpdateAsync(set => set.SetProperty(x => x.EmailState, MailState.Sent)
                        .SetProperty(x => x.SentAtUtc, DateTime.UtcNow).SetProperty(x => x.LeaseUntilUtc, (DateTime?)null)
                        .SetProperty(x => x.Body, row.Kind == "verification" ? "کد تأیید ایمیل ارسال شد." : row.Body), ct);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
            catch (Exception exception)
            {
                // Log only classification/id; SMTP exceptions may otherwise expose private recipient details.
                logger.LogWarning("Email {NotificationId} failed ({FailureType}).", row.Id, exception.GetType().Name);
                var attempt = row.Attempts + 1;
                var delay = new[] { 1, 5, 15, 60, 240 }[Math.Min(attempt - 1, 4)];
                await db.AppNotifications.Where(x => x.Id == row.Id && x.LeaseToken == token)
                    .ExecuteUpdateAsync(set => set.SetProperty(x => x.EmailState, attempt >= 5 ? MailState.Failed : MailState.Pending)
                        .SetProperty(x => x.NextAttemptUtc, DateTime.UtcNow.AddMinutes(delay))
                        .SetProperty(x => x.LeaseUntilUtc, (DateTime?)null), ct);
            }
        }
    }

    private async Task<bool> StillAllowedAsync(AppNotification row, CancellationToken ct)
    {
        var email = await db.Users.Where(x => x.Id == row.UserId).Select(x => x.Email).SingleOrDefaultAsync(ct);
        if (email is null || !string.Equals(email, row.EmailTo, StringComparison.OrdinalIgnoreCase)) return false;
        var settings = await db.NotificationSettings.AsNoTracking().SingleOrDefaultAsync(x => x.UserId == row.UserId, ct);
        if (settings is null) return false;
        if (row.Kind == "verification")
            return settings.VerificationExpiresUtc > DateTime.UtcNow && row.DedupKey == "verify:" + settings.VerificationNonce;
        if (!Verified(settings, email) || !Allows(settings, row.Kind)) return false;
        if (row.CalendarEntryId is int id && !await db.CalendarEntries.AnyAsync(x => x.Id == id && x.UserId == row.UserId && !x.IsDone && x.CancelledAtUtc == null && row.DedupKey == "calendar:" + x.Id + ":reminder:" + x.Revision, ct)) return false;
        if (row.InstallmentId is int installmentId && !await db.Installments.AnyAsync(x => x.Id == installmentId && x.UserId == row.UserId && x.PaidAtUtc == null, ct)) return false;
        return true;
    }
}

public sealed class PlanningWorker(IServiceScopeFactory scopes, ILogger<PlanningWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var engine = scope.ServiceProvider.GetRequiredService<PlanningEngine>();
                await engine.ProcessCalendarAsync(stoppingToken);
                await engine.ProcessInstallmentsAsync(stoppingToken);
                await engine.DeliverAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception exception)
            {
                logger.LogWarning("Planning worker will retry ({FailureType}); check migrations/database availability.", exception.GetType().Name);
            }
            try { await Task.Delay(TimeSpan.FromSeconds(20), stoppingToken); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
        }
    }
}
