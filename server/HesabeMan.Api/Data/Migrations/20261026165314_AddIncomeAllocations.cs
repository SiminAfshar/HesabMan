using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HesabeMan.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddIncomeAllocations : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "IncomeAllocations",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    IncomeTransactionId = table.Column<int>(type: "int", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    Percent = table.Column<decimal>(type: "decimal(5,2)", precision: 5, scale: 2, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_IncomeAllocations", x => x.Id);
                    table.CheckConstraint("CK_IncomeAllocations_Percent", "[Percent] > 0 AND [Percent] <= 100");
                    table.ForeignKey(
                        name: "FK_IncomeAllocations_Transactions_IncomeTransactionId",
                        column: x => x.IncomeTransactionId,
                        principalTable: "Transactions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_IncomeAllocations_IncomeTransactionId",
                table: "IncomeAllocations",
                column: "IncomeTransactionId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "IncomeAllocations");
        }
    }
}
