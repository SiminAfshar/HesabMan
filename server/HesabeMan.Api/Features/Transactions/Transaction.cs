using HesabeMan.Api.Features.Auth;

namespace HesabeMan.Api.Features.Transactions;

public enum TransactionType
{
    Income = 1,
    Expense = 2
}

public sealed class Transaction
{
    public int Id { get; set; }

    public string Title { get; set; } = string.Empty;

    public decimal Amount { get; set; }

    public TransactionType Type { get; set; }

    public DateOnly Date { get; set; }

    public string? Description { get; set; }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public string UserId { get; set; } = string.Empty;

    public ApplicationUser User { get; set; } = null!;
}