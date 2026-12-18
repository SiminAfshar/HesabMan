using System.ComponentModel.DataAnnotations;
using System.Globalization;
using System.Security.Claims;
using HesabeMan.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HesabeMan.Api.Features.Transactions;

[ApiController]
[Authorize]
[Route("api/transactions")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class TransactionsController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetTransactions(CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        var rows = await db.Transactions.AsNoTracking().Where(x => x.UserId == userId)
            .OrderByDescending(x => x.Date).ThenByDescending(x => x.Id).Take(100)
            .Select(x => new { id = x.Id, title = x.Title, amount = x.Amount,
                type = x.Type, date = x.Date, description = x.Description })
            .ToListAsync(cancellationToken);
        return Ok(rows);
    }

    [HttpGet("summary")]
    public async Task<IActionResult> GetSummary(CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        var now = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow,
            TimeZoneInfo.FindSystemTimeZoneById("Asia/Tehran"));
        var calendar = new PersianCalendar();
        var year = calendar.GetYear(now);
        var month = calendar.GetMonth(now);
        var firstDay = calendar.ToDateTime(year, month, 1, 0, 0, 0, 0);
        var start = DateOnly.FromDateTime(firstDay);
        var end = DateOnly.FromDateTime(calendar.AddMonths(firstDay, 1));
        var totals = await db.Transactions.AsNoTracking()
            .Where(x => x.UserId == userId && x.Date >= start && x.Date < end)
            .GroupBy(x => x.Type).Select(group => new { Type = group.Key, Amount = group.Sum(x => x.Amount) })
            .ToListAsync(cancellationToken);
        var income = totals.Where(x => x.Type == TransactionType.Income).Sum(x => x.Amount);
        var expense = totals.Where(x => x.Type == TransactionType.Expense).Sum(x => x.Amount);
        return Ok(new { year, month, income, expense, balance = income - expense });
    }

    [HttpPost]
    public async Task<IActionResult> CreateTransaction(CreateTransactionRequest request, CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        if (!ValidateRequest(request)) return ValidationProblem(ModelState);
        var row = new Transaction { UserId = userId };
        Apply(row, request);
        db.Transactions.Add(row);
        await db.SaveChangesAsync(cancellationToken);
        return StatusCode(StatusCodes.Status201Created, ToResult(row));
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> UpdateTransaction(int id, CreateTransactionRequest request, CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        if (!ValidateRequest(request)) return ValidationProblem(ModelState);
        await using var dbTransaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var row = await FindOwnedForUpdate(id, userId, cancellationToken);
        if (row is null) return NotFound(new { message = "تراکنش پیدا نشد." });
        if (await db.Installments.AnyAsync(x => x.PaymentTransactionId == id && x.UserId == userId, cancellationToken))
            return Conflict(new { message = "تراکنش پرداخت قسط از این بخش قابل ویرایش نیست." });
        if (request.Type != TransactionType.Income && await db.IncomeAllocations.AnyAsync(x => x.IncomeTransactionId == id, cancellationToken))
            return Conflict(new { message = "این درآمد سهم‌بندی شده است؛ ابتدا سهم‌هایش را پاک و ذخیره کن، سپس نوع را تغییر بده." });
        if (await db.CalendarEntries.AnyAsync(x => x.PostedTransactionId == id && x.UserId == userId, cancellationToken))
            return Conflict(new { message = "تراکنش ثبت خودکار تقویم از این بخش قابل ویرایش نیست." });
        Apply(row, request);
        await db.SaveChangesAsync(cancellationToken);
        await dbTransaction.CommitAsync(cancellationToken);
        return Ok(ToResult(row));
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> DeleteTransaction(int id, CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        await using var dbTransaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var row = await FindOwnedForUpdate(id, userId, cancellationToken);
        if (row is null) return NotFound(new { message = "تراکنش پیدا نشد." });
        if (await db.Installments.AnyAsync(x => x.PaymentTransactionId == id && x.UserId == userId, cancellationToken))
            return Conflict(new { message = "تراکنش پرداخت قسط از این بخش قابل حذف نیست." });
        if (await db.CalendarEntries.AnyAsync(x => x.PostedTransactionId == id && x.UserId == userId, cancellationToken))
            return Conflict(new { message = "تراکنش ثبت خودکار تقویم از این بخش قابل حذف نیست." });
        db.Transactions.Remove(row);
        await db.SaveChangesAsync(cancellationToken);
        await dbTransaction.CommitAsync(cancellationToken);
        return NoContent();
    }

    private Task<Transaction?> FindOwnedForUpdate(int id, string userId, CancellationToken cancellationToken) =>
        db.Transactions.FromSqlInterpolated($"SELECT * FROM [dbo].[Transactions] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = {id} AND [UserId] = {userId}")
            .SingleOrDefaultAsync(cancellationToken);

    private bool ValidateRequest(CreateTransactionRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Title)) ModelState.AddModelError(nameof(request.Title), "عنوان را وارد کن.");
        if (request.Amount != decimal.Truncate(request.Amount)) ModelState.AddModelError(nameof(request.Amount), "مبلغ تومان باید بدون اعشار باشد.");
        if (request.Date is null || request.Date == DateOnly.MinValue) ModelState.AddModelError(nameof(request.Date), "تاریخ را وارد کن.");
        return ModelState.IsValid;
    }

    private static void Apply(Transaction row, CreateTransactionRequest request)
    {
        row.Title = request.Title.Trim();
        row.Amount = request.Amount;
        row.Type = request.Type!.Value;
        row.Date = request.Date!.Value;
        row.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
    }

    private static object ToResult(Transaction row) => new
    {
        id = row.Id, title = row.Title, amount = row.Amount,
        type = row.Type, date = row.Date, description = row.Description
    };
}

public sealed class CreateTransactionRequest
{
    [Required, StringLength(150)]
    public string Title { get; set; } = string.Empty;
    [Range(typeof(decimal), "1", "999999999999999999")]
    public decimal Amount { get; set; }
    [Required, EnumDataType(typeof(TransactionType))]
    public TransactionType? Type { get; set; }
    [Required]
    public DateOnly? Date { get; set; }
    [StringLength(1000)]
    public string? Description { get; set; }
}
