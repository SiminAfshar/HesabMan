using Microsoft.EntityFrameworkCore;

namespace HesabeMan.Api.Features.Planning;

public static class PlanningModelConfiguration
{
    public static void ConfigurePlanning(this ModelBuilder builder)
    {
        builder.Entity<CalendarEntry>(entity =>
        {
            entity.ToTable("CalendarEntries", table =>
            {
                table.HasCheckConstraint("CK_CalendarEntries_Kind", "[Kind] IN (0,1,2)");
                table.HasCheckConstraint("CK_CalendarEntries_Amount", "([Kind] = 0 AND [Amount] IS NULL AND [AutoPost] = 0) OR ([Kind] IN (1,2) AND [Amount] IS NOT NULL AND [Amount] > 0)");
                table.HasCheckConstraint("CK_CalendarEntries_Reminder", "[ReminderMinutes] IS NULL OR [ReminderMinutes] BETWEEN 0 AND 10080");
            });
            entity.Property(x => x.Title).HasMaxLength(150).IsRequired();
            entity.Property(x => x.Note).HasMaxLength(2000);
            entity.Property(x => x.Amount).HasPrecision(18, 0);
            entity.Property(x => x.Time).HasMaxLength(5).IsUnicode(false);
            entity.Property(x => x.RowVersion).IsRowVersion();
            entity.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(x => x.PostedTransaction).WithMany().HasForeignKey(x => x.PostedTransactionId).OnDelete(DeleteBehavior.Restrict);
            entity.HasIndex(x => new { x.UserId, x.Date });
            entity.HasIndex(x => new { x.UserId, x.RequestId }).IsUnique();
            entity.HasIndex(x => x.RemindAtUtc);
            entity.HasIndex(x => x.OccursAtUtc);
            entity.HasIndex(x => x.PostedTransactionId).IsUnique().HasFilter("[PostedTransactionId] IS NOT NULL");
        });
        builder.Entity<NotificationSetting>(entity =>
        {
            entity.ToTable("NotificationSettings");
            entity.HasKey(x => x.UserId);
            entity.Property(x => x.UserId).HasMaxLength(450).ValueGeneratedNever();
            entity.Property(x => x.VerifiedEmail).HasMaxLength(256);
            entity.Property(x => x.VerificationEmail).HasMaxLength(256);
            entity.Property(x => x.VerificationHash).HasMaxLength(64).IsUnicode(false);
            entity.Property(x => x.VerificationNonce).HasMaxLength(32).IsUnicode(false);
            entity.HasOne(x => x.User).WithOne().HasForeignKey<NotificationSetting>(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        builder.Entity<AppNotification>(entity =>
        {
            entity.ToTable("AppNotifications");
            entity.Property(x => x.DedupKey).HasMaxLength(160).IsUnicode(false);
            entity.Property(x => x.Kind).HasMaxLength(30).IsUnicode(false);
            entity.Property(x => x.Title).HasMaxLength(180);
            entity.Property(x => x.Body).HasMaxLength(4000);
            entity.Property(x => x.EmailTo).HasMaxLength(256);
            entity.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
            entity.HasIndex(x => new { x.UserId, x.DedupKey }).IsUnique();
            entity.HasIndex(x => new { x.UserId, x.CreatedAtUtc });
            entity.HasIndex(x => new { x.EmailState, x.NextAttemptUtc });
        });
    }
}
