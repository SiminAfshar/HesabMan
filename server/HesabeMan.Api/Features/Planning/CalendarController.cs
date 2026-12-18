using System.ComponentModel.DataAnnotations;
using System.Globalization;
using System.Security.Claims;
using HesabeMan.Api.Data;
using HesabeMan.Api.Features.Transactions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HesabeMan.Api.Features.Planning;

[ApiController, Authorize, Route("api/calendar")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class CalendarController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List([FromQuery] DateOnly from, [FromQuery] DateOnly to, CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        if (from == default || to < from || to.DayNumber - from.DayNumber > 62)
            return BadRequest(new { message = "بازه تقویم باید حداکثر ۶۳ روز باشد." });
        var query = db.CalendarEntries.AsNoTracking().Where(x => x.UserId == userId && x.CancelledAtUtc == null && x.Date >= from && x.Date <= to);
        var count = await query.CountAsync(cancellationToken);
        var entries = await query.OrderBy(x => x.Date).ThenBy(x => x.Time).ThenBy(x => x.Id).Take(1000).ToListAsync(cancellationToken);
        var daily = await db.Transactions.AsNoTracking().Where(x => x.UserId == userId && x.Date >= from && x.Date <= to)
            .GroupBy(x => x.Date).Select(g => new
            {
                date = g.Key,
                income = g.Where(x => x.Type == TransactionType.Income).Sum(x => (decimal?)x.Amount) ?? 0,
                expense = g.Where(x => x.Type == TransactionType.Expense).Sum(x => (decimal?)x.Amount) ?? 0
            }).ToListAsync(cancellationToken);
        var installments = await db.Installments.AsNoTracking().Where(x => x.UserId == userId && x.PaidAtUtc == null && x.DueDate >= from && x.DueDate <= to)
            .GroupBy(x => x.DueDate).Select(g => new { date = g.Key, amount = g.Sum(x => x.Amount), count = g.Count() }).ToListAsync(cancellationToken);
        return Ok(new { entries = entries.Select(Result), daily, installments, truncated = count > 1000 });
    }

    [HttpPost]
    public async Task<IActionResult> Create(CalendarRequest request, CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        if (!Validate(request, out var occurs)) return ValidationProblem(ModelState);
        if (request.RequestId == Guid.Empty) return BadRequest(new { message = "شناسه درخواست معتبر نیست؛ فرم را دوباره باز کن." });
        var existing = await db.CalendarEntries.AsNoTracking().SingleOrDefaultAsync(x => x.UserId == userId && x.RequestId == request.RequestId, cancellationToken);
        if (existing is not null) return Ok(Result(existing));
        // Unique (UserId,RequestId) also protects retries after a lost HTTP response.
        if (await db.CalendarEntries.CountAsync(x => x.UserId == userId && x.Date == request.Date && x.CancelledAtUtc == null, cancellationToken) >= 100)
            return BadRequest(new { message = "برای یک روز حداکثر ۱۰۰ مورد می‌توانی ثبت کنی." });
        var row = new CalendarEntry { UserId = userId, RequestId = request.RequestId };
        Apply(row, request, occurs);
        db.CalendarEntries.Add(row);
        try { await db.SaveChangesAsync(cancellationToken); }
        catch (DbUpdateException)
        {
            db.ChangeTracker.Clear();
            var duplicate = await db.CalendarEntries.AsNoTracking().SingleOrDefaultAsync(x => x.UserId == userId && x.RequestId == request.RequestId, cancellationToken);
            if (duplicate is not null) return Ok(Result(duplicate));
            throw;
        }
        return StatusCode(201, Result(row));
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, CalendarRequest request, CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        if (!Validate(request, out var occurs)) return ValidationProblem(ModelState);
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var row = await Locked(id, userId, cancellationToken);
        if (row is null) return NotFound();
        if (!Matches(row, request.RowVersion)) return Conflict(new { message = "این مورد تغییر کرده؛ تقویم را تازه کن." });
        if (row.PostedTransactionId != null) return Conflict(new { message = "این مورد در تراکنش‌ها ثبت شده و از تقویم قابل ویرایش نیست." });
        await CancelQueued(row.Id, userId, cancellationToken);
        row.Revision++;
        row.RemindedAtUtc = null;
        Apply(row, request, occurs);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Ok(Result(row));
    }

    [HttpPost("{id:int}/done")]
    public async Task<IActionResult> Done(int id, EntryVersion request, CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var row = await Locked(id, userId, cancellationToken);
        if (row is null) return NotFound();
        if (!Matches(row, request.RowVersion)) return Conflict(new { message = "این مورد تغییر کرده؛ تقویم را تازه کن." });
        if (row.AutoPost && row.PostedTransactionId == null)
            return Conflict(new { message = "برای لغو ثبت خودکار، این مورد را ویرایش یا حذف کن." });
        row.IsDone = true;
        await CancelQueued(row.Id, userId, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Ok(Result(row));
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, [FromBody] EntryVersion request, CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var row = await Locked(id, userId, cancellationToken);
        if (row is null) return NotFound();
        if (!Matches(row, request.RowVersion)) return Conflict(new { message = "این مورد تغییر کرده؛ تقویم را تازه کن." });
        if (row.PostedTransactionId != null) return Conflict(new { message = "این مورد قبلاً در تراکنش‌ها ثبت شده است." });
        row.CancelledAtUtc = DateTime.UtcNow;
        await CancelQueued(row.Id, userId, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return NoContent();
    }

    private Task<CalendarEntry?> Locked(int id, string userId, CancellationToken ct) =>
        db.CalendarEntries.FromSqlInterpolated($"SELECT * FROM [dbo].[CalendarEntries] WITH (UPDLOCK,HOLDLOCK) WHERE [Id]={id} AND [UserId]={userId} AND [CancelledAtUtc] IS NULL").SingleOrDefaultAsync(ct);
    private static bool Matches(CalendarEntry row, string? version) => Convert.ToBase64String(row.RowVersion) == version;
    private async Task CancelQueued(int entryId, string userId, CancellationToken ct) =>
        await db.AppNotifications.Where(x => x.UserId == userId && x.CalendarEntryId == entryId && (x.EmailState == MailState.Pending || x.EmailState == MailState.Failed))
            .ExecuteUpdateAsync(set => set.SetProperty(x => x.EmailState, MailState.Cancelled), ct);

    private bool Validate(CalendarRequest request, out DateTime occurs)
    {
        occurs = default;
        if (string.IsNullOrWhiteSpace(request.Title)) ModelState.AddModelError("title", "عنوان را وارد کن.");
        if (!Enum.IsDefined(request.Kind)) ModelState.AddModelError("kind", "نوع معتبر نیست.");
        if (request.Date is null || request.Date.Value.Year < 622 || new PersianCalendar().GetYear(request.Date.Value.ToDateTime(TimeOnly.MinValue)) is < 1300 or > 1600)
            ModelState.AddModelError("date", "تاریخ باید بین سال‌های شمسی ۱۳۰۰ تا ۱۶۰۰ باشد.");
        if (!TimeOnly.TryParseExact(request.Time, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var time))
            ModelState.AddModelError("time", "ساعت معتبر وارد کن.");
        if (request.Kind != CalendarKind.Note && (request.Amount is null || request.Amount < 1 || request.Amount > 9007199254740991m || request.Amount != decimal.Truncate(request.Amount.Value)))
            ModelState.AddModelError("amount", "مبلغ تومان باید عدد صحیح مثبت باشد.");
        if (request.Kind == CalendarKind.Note && request.AutoPost) ModelState.AddModelError("autoPost", "برای یادداشت ثبت مالی خودکار وجود ندارد.");
        if (ModelState.IsValid)
        {
            occurs = PlanningClock.ToUtc(request.Date!.Value, time);
            if (request.AutoPost && occurs <= DateTime.UtcNow) ModelState.AddModelError("date", "زمان ثبت خودکار باید در آینده باشد.");
            if (request.ReminderMinutes is not null && occurs.AddMinutes(-request.ReminderMinutes.Value) <= DateTime.UtcNow)
                ModelState.AddModelError("reminderMinutes", "زمان یادآوری باید در آینده باشد؛ ساعت یا فاصله یادآوری را تغییر بده.");
        }
        return ModelState.IsValid;
    }
    private static void Apply(CalendarEntry row, CalendarRequest request, DateTime occurs)
    {
        row.Title = request.Title.Trim();
        row.Note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();
        row.Kind = request.Kind;
        row.Amount = request.Kind == CalendarKind.Note ? null : request.Amount;
        row.Date = request.Date!.Value;
        row.Time = request.Time;
        row.OccursAtUtc = occurs;
        row.ReminderMinutes = request.ReminderMinutes;
        row.RemindAtUtc = request.ReminderMinutes is null ? null : occurs.AddMinutes(-request.ReminderMinutes.Value);
        row.AutoPost = request.AutoPost;
        row.IsDone = false;
    }
    internal static object Result(CalendarEntry x) => new { x.Id, x.Title, x.Note, x.Kind, x.Amount, x.Date, x.Time, x.ReminderMinutes,
        x.AutoPost, x.IsDone, x.PostedTransactionId, rowVersion = Convert.ToBase64String(x.RowVersion) };
}

public sealed class CalendarRequest
{
    [Required, StringLength(150)] public string Title { get; set; } = string.Empty;
    [StringLength(2000)] public string? Note { get; set; }
    public CalendarKind Kind { get; set; }
    public decimal? Amount { get; set; }
    [Required] public DateOnly? Date { get; set; }
    [Required, RegularExpression(@"^([01]\d|2[0-3]):[0-5]\d$")] public string Time { get; set; } = "09:00";
    [Range(0,10080)] public int? ReminderMinutes { get; set; }
    public bool AutoPost { get; set; }
    public string? RowVersion { get; set; }
    public Guid RequestId { get; set; }
}
public sealed class EntryVersion { [Required] public string RowVersion { get; set; } = string.Empty; }
