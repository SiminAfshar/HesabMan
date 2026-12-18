using System.Globalization;
using System.Security.Claims;
using HesabeMan.Api.Data;
using HesabeMan.Api.Features.Transactions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HesabeMan.Api.Features.Planning;

[ApiController, Authorize, Route("api/dashboard")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class DashboardController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();
        var now = PlanningClock.IranNow;
        var calendar = new PersianCalendar();
        var year = calendar.GetYear(now);
        var month = calendar.GetMonth(now);
        var first = calendar.ToDateTime(year, month, 1, 0, 0, 0, 0);
        var start = DateOnly.FromDateTime(first);
        var end = DateOnly.FromDateTime(calendar.AddMonths(first, 1));
        // Aggregate every matching record in SQL, independently of the 100-row transaction list.
        var totals = await db.Transactions.AsNoTracking().Where(x => x.UserId == userId && x.Date >= start && x.Date < end)
            .GroupBy(x => x.Type).Select(g => new { type = g.Key, amount = g.Sum(x => x.Amount) }).ToListAsync(cancellationToken);
        var installments = await db.Installments.AsNoTracking().Where(x => x.UserId == userId && x.DueDate >= start && x.DueDate < end)
            .GroupBy(x => x.PaidAtUtc != null).Select(g => new { paid = g.Key, amount = g.Sum(x => x.Amount), count = g.Count() }).ToListAsync(cancellationToken);
        return Ok(new
        {
            year, month,
            income = totals.Where(x => x.type == TransactionType.Income).Sum(x => x.amount),
            expense = totals.Where(x => x.type == TransactionType.Expense).Sum(x => x.amount),
            paidInstallments = installments.Where(x => x.paid).Sum(x => x.amount),
            unpaidInstallments = installments.Where(x => !x.paid).Sum(x => x.amount),
            installmentCount = installments.Sum(x => x.count)
        });
    }
}
