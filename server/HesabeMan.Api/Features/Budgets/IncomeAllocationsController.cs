using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using HesabeMan.Api.Data;
using HesabeMan.Api.Features.Transactions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HesabeMan.Api.Features.Budgets;

[ApiController]
[Authorize]
[Route("api/income-allocations")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class IncomeAllocationsController(AppDbContext db) : ControllerBase
{
    private const string DefaultRemainingColor = "#73829d";
    private static readonly string[] DefaultColors =
    [
        "#67a5ff", "#42d3b0", "#f4bd60", "#b99aff", "#f282a4",
        "#57cfe8", "#df9c62", "#a3d66c", "#e19fe6", "#8fbcff",
        "#d4ca72", "#7ccf99", "#faab90", "#b5a4df", "#84b8c0",
        "#dda2b6", "#a3b971", "#e4bd9b", "#8faad4", "#c4b1a3"
    ];

    [HttpGet("incomes")]
    public async Task<IActionResult> Incomes(CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();

        var incomes = await db.Transactions.AsNoTracking()
            .Where(x => x.UserId == userId && x.Type == TransactionType.Income)
            .OrderByDescending(x => x.Date).ThenByDescending(x => x.Id)
            .Take(100)
            .Select(x => new { id = x.Id, title = x.Title, amount = x.Amount, date = x.Date })
            .ToListAsync(cancellationToken);
        return Ok(incomes);
    }

    [HttpGet("{incomeId:int}")]
    public async Task<IActionResult> Get(int incomeId, CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();

        var income = await db.Transactions.AsNoTracking().SingleOrDefaultAsync(
            x => x.Id == incomeId && x.UserId == userId && x.Type == TransactionType.Income,
            cancellationToken);
        if (income is null) return NotFound(new { message = "درآمد پیدا نشد." });

        var rows = await db.IncomeAllocations.AsNoTracking()
            .Where(x => x.IncomeTransactionId == incomeId)
            .OrderBy(x => x.Id).ToListAsync(cancellationToken);
        var style = await db.IncomeAllocationStyles.AsNoTracking()
            .SingleOrDefaultAsync(x => x.IncomeTransactionId == incomeId, cancellationToken);
        return Ok(BuildResult(income, rows, style?.RemainingColor));
    }

    [HttpPut("{incomeId:int}")]
    public async Task<IActionResult> Save(
        int incomeId, SaveAllocationsRequest request, CancellationToken cancellationToken)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId)) return Unauthorized();

        if (request.Rules is null) return BadRequest(new { message = "سهم‌ها را ارسال کن." });

        foreach (var rule in request.Rules)
        {
            if (rule is null || string.IsNullOrWhiteSpace(rule.Title))
                ModelState.AddModelError("Rules", "عنوان هر سهم را وارد کن.");
            if (rule is not null && rule.Percent * 100 != decimal.Truncate(rule.Percent * 100))
                ModelState.AddModelError("Rules", "درصد حداکثر دو رقم اعشار داشته باشد.");
        }

        if (request.Rules.Sum(x => x?.Percent ?? 0) > 100)
            ModelState.AddModelError("Rules", "مجموع درصدها نباید بیشتر از ۱۰۰ باشد.");
        if (!ModelState.IsValid) return ValidationProblem(ModelState);

        // Serialize replacements for this income so two saves cannot mix their rules.
        // Parameters are bound by FromSqlInterpolated, never concatenated into SQL.
        await using var dbTransaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var income = await db.Transactions.FromSqlInterpolated($"SELECT * FROM [dbo].[Transactions] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = {incomeId} AND [UserId] = {userId}")
            .SingleOrDefaultAsync(cancellationToken);

        if (income is null || income.Type != TransactionType.Income)
            return NotFound(new { message = "درآمد پیدا نشد." });

        var oldRows = await db.IncomeAllocations
            .Where(x => x.IncomeTransactionId == incomeId).ToListAsync(cancellationToken);
        db.IncomeAllocations.RemoveRange(oldRows);

        var rows = request.Rules.Select(x => new IncomeAllocation
        {
            IncomeTransactionId = incomeId,
            Title = x!.Title.Trim(),
            Percent = x.Percent,
            Color = NormalizeColor(x.Color)
        }).ToList();

        var style = await db.IncomeAllocationStyles
            .SingleOrDefaultAsync(x => x.IncomeTransactionId == incomeId, cancellationToken);
        if (style is null)
        {
            style = new IncomeAllocationStyle { IncomeTransactionId = incomeId };
            db.IncomeAllocationStyles.Add(style);
        }
        style.RemainingColor = NormalizeColor(request.RemainingColor) ?? style.RemainingColor;

        db.IncomeAllocations.AddRange(rows);
        await db.SaveChangesAsync(cancellationToken);
        await dbTransaction.CommitAsync(cancellationToken);
        return Ok(BuildResult(income, rows, style.RemainingColor));
    }

    private static string? NormalizeColor(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.ToLowerInvariant();

    private static object BuildResult(Transaction income, IEnumerable<IncomeAllocation> rows, string? remainingColor)
    {
        var rules = rows.Select((x, index) => new
        {
            title = x.Title,
            percent = x.Percent,
            color = x.Color ?? DefaultColors[index % DefaultColors.Length],
            amount = decimal.Floor(income.Amount * x.Percent / 100)
        }).ToArray();
        return new
        {
            incomeId = income.Id,
            incomeTitle = income.Title,
            incomeAmount = income.Amount,
            totalPercent = rules.Sum(x => x.percent),
            allocatedAmount = rules.Sum(x => x.amount),
            remainingAmount = income.Amount - rules.Sum(x => x.amount),
            remainingColor = remainingColor ?? DefaultRemainingColor,
            rules
        };
    }
}

public sealed class SaveAllocationsRequest
{
    [Required]
    [MaxLength(20)]
    public List<AllocationRuleRequest?>? Rules { get; set; }

    [StringLength(7)]
    [RegularExpression("^#[0-9a-fA-F]{6}$", ErrorMessage = "رنگ باقی‌مانده باید یک کد HEX شش‌رقمی مثل #73829d باشد.")]
    public string? RemainingColor { get; set; }
}

public sealed class AllocationRuleRequest
{
    [Required]
    [StringLength(80)]
    public string Title { get; set; } = string.Empty;

    [Range(typeof(decimal), "0.01", "100")]
    public decimal Percent { get; set; }

    [StringLength(7)]
    [RegularExpression("^#[0-9a-fA-F]{6}$", ErrorMessage = "رنگ سهم باید یک کد HEX شش‌رقمی مثل #67a5ff باشد.")]
    public string? Color { get; set; }
}
