using HesabeMan.Api.Features.Auth;
using HesabeMan.Api.Features.Transactions;

namespace HesabeMan.Api.Features.Installments;

public sealed class Installment
{
    public int Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public DateOnly DueDate { get; set; }
    public string? Description { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? PaidAtUtc { get; set; }
    public int? PaymentTransactionId { get; set; }
    public Transaction? PaymentTransaction { get; set; }
    public string UserId { get; set; } = string.Empty;
    public ApplicationUser User { get; set; } = null!;
    public byte[] RowVersion { get; set; } = [];
}
