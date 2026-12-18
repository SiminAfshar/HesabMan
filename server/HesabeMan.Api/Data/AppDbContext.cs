using HesabeMan.Api.Features.Auth;
using HesabeMan.Api.Features.Budgets;
using HesabeMan.Api.Features.Installments;
using HesabeMan.Api.Features.Profile;
using HesabeMan.Api.Features.Planning;
using HesabeMan.Api.Features.Transactions;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace HesabeMan.Api.Data;

public class AppDbContext : IdentityDbContext<ApplicationUser>
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }
    public DbSet<Transaction> Transactions => Set<Transaction>();
    public DbSet<Installment> Installments => Set<Installment>();
    public DbSet<IncomeAllocation> IncomeAllocations => Set<IncomeAllocation>();
    public DbSet<IncomeAllocationStyle> IncomeAllocationStyles => Set<IncomeAllocationStyle>();
    public DbSet<UserAvatar> UserAvatars => Set<UserAvatar>();

    public DbSet<CalendarEntry> CalendarEntries => Set<CalendarEntry>();
    public DbSet<AppNotification> AppNotifications => Set<AppNotification>();
    public DbSet<NotificationSetting> NotificationSettings => Set<NotificationSetting>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        builder.ConfigurePlanning();
        builder.Entity<ApplicationUser>().Property(x => x.DisplayName).HasMaxLength(100);
        builder.Entity<UserAvatar>(entity =>
        {
            entity.ToTable("UserAvatars");
            entity.HasKey(x => x.UserId);
            entity.Property(x => x.UserId).HasMaxLength(450).ValueGeneratedNever();
            entity.Property(x => x.Content).HasColumnType("varbinary(max)").IsRequired();
            entity.HasOne(x => x.User).WithOne().HasForeignKey<UserAvatar>(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });
        builder.Entity<Transaction>(entity =>
        {
            entity.Property(x => x.Title).HasMaxLength(150).IsRequired();
            entity.Property(x => x.Amount).HasPrecision(18, 0);
            entity.Property(x => x.Description).HasMaxLength(1000);
            entity.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasIndex(x => new { x.UserId, x.Date });
            entity.ToTable("Transactions", table =>
            {
                table.HasCheckConstraint("CK_Transactions_Amount", "[Amount] > 0");
                table.HasCheckConstraint("CK_Transactions_Type", "[Type] IN (1, 2)");
            });
        });

        builder.Entity<Installment>(entity =>
        {
            entity.Property(x => x.Title).HasMaxLength(150).IsRequired();
            entity.Property(x => x.Amount).HasPrecision(18, 0);
            entity.Property(x => x.Description).HasMaxLength(1000);
            entity.Property(x => x.RowVersion).IsRowVersion();
            entity.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(x => x.PaymentTransaction).WithMany()
                .HasForeignKey(x => x.PaymentTransactionId).OnDelete(DeleteBehavior.Restrict);
            entity.HasIndex(x => new { x.UserId, x.DueDate });
            entity.HasIndex(x => x.PaymentTransactionId).IsUnique()
                .HasFilter("[PaymentTransactionId] IS NOT NULL");
            entity.ToTable("Installments", table =>
            {
                table.HasCheckConstraint("CK_Installments_Amount", "[Amount] > 0");
                table.HasCheckConstraint("CK_Installments_Payment",
                    "([PaidAtUtc] IS NULL AND [PaymentTransactionId] IS NULL) OR "
                    + "([PaidAtUtc] IS NOT NULL AND [PaymentTransactionId] IS NOT NULL)");
            });
        });

        builder.Entity<IncomeAllocation>(entity =>
        {
            entity.Property(x => x.Title).HasMaxLength(80).IsRequired();
            entity.Property(x => x.Percent).HasPrecision(5, 2);
            entity.Property(x => x.Color).HasMaxLength(7).IsUnicode(false);
            entity.HasOne(x => x.IncomeTransaction).WithMany()
                .HasForeignKey(x => x.IncomeTransactionId).OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(x => x.IncomeTransactionId);
            entity.ToTable("IncomeAllocations", table =>
            {
                table.HasCheckConstraint("CK_IncomeAllocations_Percent", "[Percent] > 0 AND [Percent] <= 100");
            });
        });
        builder.Entity<IncomeAllocationStyle>(entity =>
        {
            entity.ToTable("IncomeAllocationStyles");
            entity.HasKey(x => x.IncomeTransactionId);
            entity.Property(x => x.IncomeTransactionId).ValueGeneratedNever();
            entity.Property(x => x.RemainingColor).HasMaxLength(7).IsUnicode(false).IsRequired();
            entity.HasOne(x => x.IncomeTransaction).WithOne()
                .HasForeignKey<IncomeAllocationStyle>(x => x.IncomeTransactionId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }
}
