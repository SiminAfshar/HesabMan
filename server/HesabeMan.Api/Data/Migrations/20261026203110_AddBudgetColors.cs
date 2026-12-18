using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HesabeMan.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddBudgetColors : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Color",
                table: "IncomeAllocations",
                type: "varchar(7)",
                unicode: false,
                maxLength: 7,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "IncomeAllocationStyles",
                columns: table => new
                {
                    IncomeTransactionId = table.Column<int>(type: "int", nullable: false),
                    RemainingColor = table.Column<string>(type: "varchar(7)", unicode: false, maxLength: 7, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_IncomeAllocationStyles", x => x.IncomeTransactionId);
                    table.ForeignKey(
                        name: "FK_IncomeAllocationStyles_Transactions_IncomeTransactionId",
                        column: x => x.IncomeTransactionId,
                        principalTable: "Transactions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "IncomeAllocationStyles");

            migrationBuilder.DropColumn(
                name: "Color",
                table: "IncomeAllocations");
        }
    }
}
