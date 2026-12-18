using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HesabeMan.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddDashboardCalendarNotifications : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "AppNotifications",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                    DedupKey = table.Column<string>(type: "varchar(160)", unicode: false, maxLength: 160, nullable: false),
                    Kind = table.Column<string>(type: "varchar(30)", unicode: false, maxLength: 30, nullable: false),
                    Title = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: false),
                    Body = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false),
                    CalendarEntryId = table.Column<int>(type: "int", nullable: true),
                    InstallmentId = table.Column<int>(type: "int", nullable: true),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ReadAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    EmailState = table.Column<int>(type: "int", nullable: false),
                    EmailTo = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: true),
                    Attempts = table.Column<int>(type: "int", nullable: false),
                    NextAttemptUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    LeaseUntilUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    LeaseToken = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    SentAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AppNotifications", x => x.Id);
                    table.ForeignKey(
                        name: "FK_AppNotifications_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "CalendarEntries",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<string>(type: "nvarchar(450)", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    Note = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                    Kind = table.Column<int>(type: "int", nullable: false),
                    Amount = table.Column<decimal>(type: "decimal(18,0)", precision: 18, scale: 0, nullable: true),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    Time = table.Column<string>(type: "varchar(5)", unicode: false, maxLength: 5, nullable: false),
                    OccursAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ReminderMinutes = table.Column<int>(type: "int", nullable: true),
                    RemindAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    RemindedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    AutoPost = table.Column<bool>(type: "bit", nullable: false),
                    IsDone = table.Column<bool>(type: "bit", nullable: false),
                    CancelledAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    Revision = table.Column<int>(type: "int", nullable: false),
                    RequestId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PostedTransactionId = table.Column<int>(type: "int", nullable: true),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CalendarEntries", x => x.Id);
                    table.CheckConstraint("CK_CalendarEntries_Amount", "([Kind] = 0 AND [Amount] IS NULL AND [AutoPost] = 0) OR ([Kind] IN (1,2) AND [Amount] IS NOT NULL AND [Amount] > 0)");
                    table.CheckConstraint("CK_CalendarEntries_Kind", "[Kind] IN (0,1,2)");
                    table.CheckConstraint("CK_CalendarEntries_Reminder", "[ReminderMinutes] IS NULL OR [ReminderMinutes] BETWEEN 0 AND 10080");
                    table.ForeignKey(
                        name: "FK_CalendarEntries_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CalendarEntries_Transactions_PostedTransactionId",
                        column: x => x.PostedTransactionId,
                        principalTable: "Transactions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "NotificationSettings",
                columns: table => new
                {
                    UserId = table.Column<string>(type: "nvarchar(450)", maxLength: 450, nullable: false),
                    EmailEnabled = table.Column<bool>(type: "bit", nullable: false),
                    CalendarEmails = table.Column<bool>(type: "bit", nullable: false),
                    InstallmentEmails = table.Column<bool>(type: "bit", nullable: false),
                    FinancialEmails = table.Column<bool>(type: "bit", nullable: false),
                    VerifiedEmail = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: true),
                    VerificationEmail = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: true),
                    VerificationHash = table.Column<string>(type: "varchar(64)", unicode: false, maxLength: 64, nullable: true),
                    VerificationNonce = table.Column<string>(type: "varchar(32)", unicode: false, maxLength: 32, nullable: true),
                    VerificationExpiresUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    VerificationAttempts = table.Column<int>(type: "int", nullable: false),
                    LastVerificationUtc = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_NotificationSettings", x => x.UserId);
                    table.ForeignKey(
                        name: "FK_NotificationSettings_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_AppNotifications_EmailState_NextAttemptUtc",
                table: "AppNotifications",
                columns: new[] { "EmailState", "NextAttemptUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_AppNotifications_UserId_CreatedAtUtc",
                table: "AppNotifications",
                columns: new[] { "UserId", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_AppNotifications_UserId_DedupKey",
                table: "AppNotifications",
                columns: new[] { "UserId", "DedupKey" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CalendarEntries_OccursAtUtc",
                table: "CalendarEntries",
                column: "OccursAtUtc");

            migrationBuilder.CreateIndex(
                name: "IX_CalendarEntries_PostedTransactionId",
                table: "CalendarEntries",
                column: "PostedTransactionId",
                unique: true,
                filter: "[PostedTransactionId] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_CalendarEntries_RemindAtUtc",
                table: "CalendarEntries",
                column: "RemindAtUtc");

            migrationBuilder.CreateIndex(
                name: "IX_CalendarEntries_UserId_Date",
                table: "CalendarEntries",
                columns: new[] { "UserId", "Date" });

            migrationBuilder.CreateIndex(
                name: "IX_CalendarEntries_UserId_RequestId",
                table: "CalendarEntries",
                columns: new[] { "UserId", "RequestId" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AppNotifications");

            migrationBuilder.DropTable(
                name: "CalendarEntries");

            migrationBuilder.DropTable(
                name: "NotificationSettings");
        }
    }
}
