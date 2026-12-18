using System.ComponentModel.DataAnnotations;
using System.Globalization;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using HesabeMan.Api.Data;
using HesabeMan.Api.Features.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace HesabeMan.Api.Features.Planning;

[ApiController, Authorize, Route("api/notifications")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class NotificationsController(AppDbContext db, PlanningEngine engine, EmailSender sender) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List([FromQuery] int page = 1, CancellationToken cancellationToken = default)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        page = Math.Clamp(page, 1, 10000);
        var query = db.AppNotifications.AsNoTracking().Where(x => x.UserId == userId && x.Kind != "verification");
        var count = await query.CountAsync(cancellationToken);
        var unread = await query.CountAsync(x => x.ReadAtUtc == null, cancellationToken);
        var items = await query.OrderByDescending(x => x.Id).Skip((page - 1) * 20).Take(20)
            .Select(x => new { x.Id, x.Title, x.Body, x.Kind, x.CreatedAtUtc, x.ReadAtUtc, x.EmailState, x.SentAtUtc, x.Attempts })
            .ToListAsync(cancellationToken);
        return Ok(new { items, unread, count, page });
    }

    [HttpPost("read")]
    public async Task<IActionResult> Read(CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        await db.AppNotifications.Where(x => x.UserId == userId && x.ReadAtUtc == null)
            .ExecuteUpdateAsync(set => set.SetProperty(x => x.ReadAtUtc, DateTime.UtcNow), cancellationToken);
        return Ok(new { message = "اعلان‌ها خوانده شدند." });
    }

    [HttpGet("settings")]
    public async Task<IActionResult> Settings(CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        var email = await db.Users.Where(x => x.Id == userId).Select(x => x.Email).SingleAsync(cancellationToken);
        var setting = await db.NotificationSettings.AsNoTracking().SingleOrDefaultAsync(x => x.UserId == userId, cancellationToken) ?? new();
        return Ok(SettingsResult(setting, email));
    }

    [HttpPut("settings")]
    public async Task<IActionResult> UpdateSettings(NotificationPreferences request, CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var user = await LockUser(userId, cancellationToken);
        var setting = await GetSetting(userId, cancellationToken);
        if (request.EmailEnabled && !PlanningEngine.Verified(setting, user.Email)) return BadRequest(new { message = "ابتدا ایمیل حساب را تأیید کن." });
        setting.EmailEnabled = request.EmailEnabled;
        setting.CalendarEmails = request.CalendarEmails;
        setting.InstallmentEmails = request.InstallmentEmails;
        setting.FinancialEmails = request.FinancialEmails;
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Ok(SettingsResult(setting, user.Email));
    }

    [HttpPost("email-code"), EnableRateLimiting("auth")]
    public async Task<IActionResult> SendCode(CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        if (!sender.IsConfigured) return StatusCode(503, new { message = "سرویس ارسال ایمیل هنوز در بک‌اند تنظیم نشده است." });
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var user = await LockUser(userId, cancellationToken);
        if (string.IsNullOrWhiteSpace(user.Email)) return BadRequest(new { message = "حساب ایمیل ندارد." });
        var setting = await GetSetting(userId, cancellationToken);
        if (setting.LastVerificationUtc > DateTime.UtcNow.AddMinutes(-10))
            return StatusCode(429, new { message = "کد قبلی تا ۱۰ دقیقه معتبر است؛ برای کد جدید صبر کن." });
        var code = RandomNumberGenerator.GetInt32(100000, 1000000).ToString(CultureInfo.InvariantCulture);
        var nonce = Guid.NewGuid().ToString("N");
        setting.VerificationEmail = user.Email;
        setting.VerificationNonce = nonce;
        setting.VerificationHash = Hash(nonce, code);
        setting.VerificationExpiresUtc = DateTime.UtcNow.AddMinutes(10);
        setting.LastVerificationUtc = DateTime.UtcNow;
        setting.VerificationAttempts = 0;
        db.AppNotifications.Add(new AppNotification { UserId = userId, DedupKey = "verify:" + nonce, Kind = "verification",
            Title = "کد تأیید ایمیل حساب‌من", Body = $"کد تأیید شما: {code}\nاین کد تا ۱۰ دقیقه اعتبار دارد.\nاگر درخواست نداده‌ای این پیام را نادیده بگیر.",
            EmailTo = user.Email, EmailState = MailState.Pending, NextAttemptUtc = DateTime.UtcNow });
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Ok(new { message = "کد در صف ارسال قرار گرفت؛ ایمیل و پوشه Spam را بررسی کن. اعتبار کد ۱۰ دقیقه است." });
    }

    [HttpPost("verify-email"), EnableRateLimiting("auth")]
    public async Task<IActionResult> Verify(EmailCode request, CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var user = await LockUser(userId, cancellationToken);
        var setting = await GetSetting(userId, cancellationToken);
        if (setting.VerificationHash is null || setting.VerificationNonce is null || setting.VerificationExpiresUtc is null || setting.VerificationExpiresUtc <= DateTime.UtcNow || setting.VerificationAttempts >= 5 || !string.Equals(setting.VerificationEmail, user.Email, StringComparison.OrdinalIgnoreCase))
            return BadRequest(new { message = "کد منقضی شده یا تعداد تلاش‌ها تمام شده؛ کد جدید بگیر." });
        setting.VerificationAttempts++;
        var matches = CryptographicOperations.FixedTimeEquals(Convert.FromHexString(setting.VerificationHash), Convert.FromHexString(Hash(setting.VerificationNonce, request.Code)));
        // Commit failed attempts as well, otherwise a rollback would permit unlimited guessing.
        if (!matches)
        {
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            return BadRequest(new { message = "کد تأیید درست نیست." });
        }
        setting.VerifiedEmail = user.Email;
        setting.VerificationEmail = null;
        setting.VerificationHash = null;
        setting.VerificationNonce = null;
        setting.VerificationExpiresUtc = null;
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Ok(SettingsResult(setting, user.Email));
    }

    [HttpPost("test-email"), EnableRateLimiting("auth")]
    public async Task<IActionResult> TestEmail(CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        if (!sender.IsConfigured) return StatusCode(503, new { message = "سرویس ایمیل هنوز تنظیم نشده است." });
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var user = await LockUser(userId, cancellationToken);
        var settings = await GetSetting(userId, cancellationToken);
        if (!settings.EmailEnabled || !PlanningEngine.Verified(settings, user.Email)) return BadRequest(new { message = "ابتدا ایمیل را تأیید و ارسال ایمیل را فعال کن." });
        if (await db.AppNotifications.AnyAsync(x => x.UserId == userId && x.Kind == "test" && x.CreatedAtUtc > DateTime.UtcNow.AddMinutes(-1), cancellationToken))
            return StatusCode(429, new { message = "برای ایمیل آزمایشی بعدی یک دقیقه صبر کن." });
        await db.SaveChangesAsync(cancellationToken);
        await engine.QueueAsync(userId, "test:" + Guid.NewGuid().ToString("N"), "test", "ایمیل آزمایشی حساب‌من", "ارسال ایمیل حساب‌من برای این حساب فعال است.", cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Ok(new { message = "ایمیل آزمایشی در صف ارسال قرار گرفت؛ وضعیتش را در فهرست اعلان‌ها ببین." });
    }

    [HttpPost("{id:long}/retry"), EnableRateLimiting("auth")]
    public async Task<IActionResult> Retry(long id, CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        var updated = await db.AppNotifications.Where(x => x.Id == id && x.UserId == userId && x.Kind != "verification" && x.EmailState == MailState.Failed)
            .ExecuteUpdateAsync(set => set.SetProperty(x => x.EmailState, MailState.Pending).SetProperty(x => x.Attempts, 0)
                .SetProperty(x => x.NextAttemptUtc, DateTime.UtcNow), cancellationToken);
        return updated == 0 ? NotFound() : Ok(new { message = "دوباره در صف ارسال قرار گرفت." });
    }

    private Task<ApplicationUser> LockUser(string userId, CancellationToken ct) =>
        db.Users.FromSqlInterpolated($"SELECT * FROM [dbo].[AspNetUsers] WITH (UPDLOCK,HOLDLOCK) WHERE [Id]={userId}").SingleAsync(ct);
    private async Task<NotificationSetting> GetSetting(string userId, CancellationToken ct)
    {
        var setting = await db.NotificationSettings.SingleOrDefaultAsync(x => x.UserId == userId, ct);
        if (setting is not null) return setting;
        setting = new NotificationSetting { UserId = userId };
        db.NotificationSettings.Add(setting);
        return setting;
    }
    private object SettingsResult(NotificationSetting x, string? email) => new { email, verified = PlanningEngine.Verified(x, email),
        smtpConfigured = sender.IsConfigured, x.EmailEnabled, x.CalendarEmails, x.InstallmentEmails, x.FinancialEmails };
    private static string Hash(string nonce, string code) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(nonce + ":" + code)));
}
public sealed class NotificationPreferences
{
    public bool EmailEnabled { get; set; }
    public bool CalendarEmails { get; set; } = true;
    public bool InstallmentEmails { get; set; } = true;
    public bool FinancialEmails { get; set; } = true;
}
public sealed class EmailCode { [Required, RegularExpression(@"^\d{6}$")] public string Code { get; set; } = string.Empty; }
