using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using HesabeMan.Api.Data;
using HesabeMan.Api.Features.Transactions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HesabeMan.Api.Features.Installments;

[ApiController]
[Authorize]
[Route("api/installments")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class InstallmentsController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetInstallments(CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        return Ok(await db.Installments.AsNoTracking().Where(x => x.UserId == userId)
            .OrderBy(x => x.PaidAtUtc != null).ThenBy(x => x.DueDate).ThenBy(x => x.Id)
            .Take(100).Select(x => new { id = x.Id, title = x.Title, amount = x.Amount,
                dueDate = x.DueDate, description = x.Description, isPaid = x.PaidAtUtc != null,
                paidAtUtc = x.PaidAtUtc, paymentTransactionId = x.PaymentTransactionId })
            .ToListAsync(cancellationToken));
    }

    [HttpPost]
    public async Task<IActionResult> CreateInstallment(CreateInstallmentRequest request, CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        if (string.IsNullOrWhiteSpace(request.Title)) ModelState.AddModelError(nameof(request.Title), "عنوان قسط را وارد کن.");
        if (request.Amount != decimal.Truncate(request.Amount)) ModelState.AddModelError(nameof(request.Amount), "مبلغ باید بدون اعشار باشد.");
        if (request.DueDate is null || request.DueDate == DateOnly.MinValue) ModelState.AddModelError(nameof(request.DueDate), "تاریخ سررسید را وارد کن.");
        if (!ModelState.IsValid) return ValidationProblem(ModelState);
        var row = new Installment { UserId = userId, Title = request.Title.Trim(), Amount = request.Amount,
            DueDate = request.DueDate!.Value, Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim() };
        db.Installments.Add(row);
        await db.SaveChangesAsync(cancellationToken);
        return StatusCode(StatusCodes.Status201Created, ToResult(row));
    }

    [HttpPost("{id:int}/pay")]
    public async Task<IActionResult> PayInstallment(int id, CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        var row = await db.Installments.SingleOrDefaultAsync(x => x.Id == id && x.UserId == userId, cancellationToken);
        if (row is null) return NotFound(new { message = "قسط پیدا نشد." });
        if (row.PaidAtUtc is not null) return Conflict(new { message = "این قسط قبلاً پرداخت شده؛ صفحه را تازه کن." });
        var nowUtc = DateTime.UtcNow;
        var iranNow = TimeZoneInfo.ConvertTimeFromUtc(nowUtc, TimeZoneInfo.FindSystemTimeZoneById("Asia/Tehran"));
        var payment = new Transaction { Title = row.Title, Amount = row.Amount, Type = TransactionType.Expense,
            Date = DateOnly.FromDateTime(iranNow), Description = row.Description, UserId = userId };
        db.Transactions.Add(payment);
        row.PaymentTransaction = payment;
        row.PaidAtUtc = nowUtc;
        try { await db.SaveChangesAsync(cancellationToken); }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(new { message = "وضعیت قسط هم‌زمان تغییر کرده؛ صفحه را تازه کن." });
        }
        return Ok(ToResult(row));
    }

    private static object ToResult(Installment row) => new { id = row.Id, title = row.Title,
        amount = row.Amount, dueDate = row.DueDate, description = row.Description,
        isPaid = row.PaidAtUtc is not null, paidAtUtc = row.PaidAtUtc,
        paymentTransactionId = row.PaymentTransactionId };
}

public sealed class CreateInstallmentRequest
{
    [Required, StringLength(150)] public string Title { get; set; } = string.Empty;
    [Range(typeof(decimal), "1", "999999999999999999")] public decimal Amount { get; set; }
    [Required] public DateOnly? DueDate { get; set; }
    [StringLength(1000)] public string? Description { get; set; }
}
