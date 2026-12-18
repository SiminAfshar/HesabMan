using HesabeMan.Api.Features.Transactions;

namespace HesabeMan.Api.Features.Budgets;

public sealed class IncomeAllocation
{
    public int Id { get; set; }
    public int IncomeTransactionId { get; set; }
    public Transaction IncomeTransaction { get; set; } = null!;
    public string Title { get; set; } = string.Empty;
    public decimal Percent { get; set; }
    public string? Color { get; set; }
}
