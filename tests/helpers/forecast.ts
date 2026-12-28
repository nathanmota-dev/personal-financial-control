import type { AppDb } from "@/lib/db";
import { createAccount } from "@/lib/server/accounts";
import { createCategory } from "@/lib/server/categories";
import { createCreditCardCharge } from "@/lib/server/credit-card";
import { createRecurringTemplate } from "@/lib/server/recurring";
import { createTransaction } from "@/lib/server/transactions";

type RuleInput = { accountId: string; amountCents: number; dayOfMonth: number; description?: string; type?: "income" | "expense" | "investment_contribution"; startMonth?: string };
type EntryInput = { accountId: string; amountCents: number; date: string; type?: "income" | "expense" | "investment_contribution"; status?: "pending" | "posted"; description?: string; importFingerprint?: string };

/** One account of each type, one category of each group and short writers for the entries of a month. */
export async function seedForecast(db: AppDb, initialBalanceCents = 100_000) {
  const account = async (name: string, type: Parameters<typeof createAccount>[0]["type"], cents = 0) =>
    (await createAccount({ name, type, initialBalanceCents: cents, ...(type === "credit" ? { creditClosingDay: 3, creditDueDay: 20 } : {}) }, db)).id;
  const category = async (name: string, group: Parameters<typeof createCategory>[0]["group"]) => (await createCategory({ name, group }, db)).id;
  const accounts = { checking: await account("Conta", "checking", initialBalanceCents), savings: await account("Reserva", "savings", 900_000), card: await account("Cartão", "credit") };
  const categories = { income: await category("Salário", "income"), expense: await category("Moradia", "fixed_expense"), investment_contribution: await category("Aporte", "investment") };
  return {
    ...accounts,
    categories,
    rule: ({ type = "expense", description = "Aluguel", startMonth = "2026-01", ...input }: RuleInput) =>
      createRecurringTemplate({ ...input, type, description, startMonth, categoryId: categories[type] }, db),
    entry: ({ type = "expense", status = "posted", description = "Lançamento", date, ...input }: EntryInput) =>
      createTransaction({ ...input, type, status, description, transactionDate: date, competenceMonth: date.slice(0, 7), categoryId: categories[type] }, db),
    purchase: (accountId: string, amountCents: number, purchaseDate: string) =>
      createCreditCardCharge({ accountId, categoryId: categories.expense, description: "Compra", purchaseDate, totalAmountCents: amountCents, installmentCount: 1 }, db),
  };
}
