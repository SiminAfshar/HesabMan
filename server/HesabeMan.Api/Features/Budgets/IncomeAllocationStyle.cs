using HesabeMan.Api.Features.Transactions;

namespace HesabeMan.Api.Features.Budgets;

public sealed class IncomeAllocationStyle
{
    public int IncomeTransactionId { get; set; }
    public Transaction IncomeTransaction { get; set; } = null!;
    public string RemainingColor { get; set; } = "#73829d";
}
