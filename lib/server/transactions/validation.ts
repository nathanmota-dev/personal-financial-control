import type { AppDb } from "@/lib/db";
import { getFinanceDatabase } from "@/lib/db";
import {
categories,
transactionFundingLinks
} from "@/lib/db/schema";
import { scopedUpdateFields } from "@/lib/server/scoped-update-fields";
import { isPendingCategory } from "@/lib/pending-category";
import { invariant } from "@/lib/server/errors";
import { investmentReductionSelectionSchema } from "@/lib/server/investment-reconciliation";
import { and,eq } from "drizzle-orm";
import { z } from "zod";
import { assertNonCreditAccount } from "./account-rules";


export const transactionSchema = z.object({
  accountId: z.string().uuid(),
  categoryId: z.string().uuid().nullable().optional(),
  /** Only on income: the expense category this money gives back. */
  refundCategoryId: z.string().uuid().nullable().optional(),
  type: z.enum([
    "income",
    "expense",
    "investment_contribution",
    "investment_withdrawal",
  ]),
  status: z.enum(["pending", "posted", "cancelled"]).default("posted"),
  amountCents: z.number().int().positive(),
  transactionDate: z.string(),
  competenceMonth: z.string(),
  description: z.string().trim().min(1),
  notes: z.string().trim().optional(),
  importFingerprint: z.string().trim().min(1).max(255).optional(),
  recurringTemplateId: z.string().uuid().optional(),
  fundingSource: z.enum(["account", "investments"]).optional(),
  sourceSelections: z.array(investmentReductionSelectionSchema).optional(),
  sources: z.array(investmentReductionSelectionSchema).optional(),
});

export const updateTransactionSchema = transactionSchema.partial().extend(scopedUpdateFields);

export type TransactionValues = z.infer<typeof transactionSchema>;

export type TransactionDbTransaction = Parameters<Parameters<AppDb["transaction"]>[0]>[0];

export type TransactionLinkRow = typeof transactionFundingLinks.$inferSelect;

export async function resolveDb(database?: TransactionDb) {
  return database ?? getFinanceDatabase();
}

export type TransactionDb = AppDb | TransactionDbTransaction;

export function sourceSelectionsFromInput(input: {
  sourceSelections?: TransactionValues["sourceSelections"];
  sources?: TransactionValues["sources"];
}) {
  return input.sourceSelections ?? input.sources;
}

export function isLiquidAccountType(type: string) {
  return type === "checking" || type === "savings" || type === "cash";
}

export function isInvestmentMovementType(type: TransactionValues["type"]) {
  return type === "investment_contribution" || type === "investment_withdrawal";
}

export function isImportedInvestmentMovement(value: { type: TransactionValues["type"]; importFingerprint: string | null }) {
  return isInvestmentMovementType(value.type) && Boolean(value.importFingerprint?.startsWith("pluggy:"));
}

export function automaticWithdrawalDescription(description: string) {
  return `Resgate automático: ${description}`;
}

export async function findInvestmentFundingCategory(database: TransactionDb) {
  const category = await database.query.categories.findFirst({
    where: and(
      eq(categories.name, "Investimentos"),
      eq(categories.group, "investment"),
      eq(categories.isArchived, false)
    ),
  });

  invariant(
    category,
    "INVESTMENT_FUNDING_CATEGORY_NOT_FOUND",
    'Crie ou reative a categoria de investimento "Investimentos" antes de pagar uma despesa com investimentos.'
  );

  return category;
}

/** What a create and an update write the same way. */
export function transactionColumns(values: TransactionValues) {
  const { accountId, type, status, amountCents, transactionDate, competenceMonth, description } = values;
  return {
    accountId, type, status, amountCents, transactionDate, competenceMonth, description,
    categoryId: values.categoryId ?? null,
    refundCategoryId: values.refundCategoryId ?? null,
    notes: values.notes ?? null,
    recurringTemplateId: values.recurringTemplateId ?? null,
  };
}

/** A refund lowers what was spent in a category, so it needs a real expense category to lower. */
async function assertRefund(input: Pick<TransactionValues, "type" | "refundCategoryId">, database: TransactionDb) {
  const { refundCategoryId } = input;
  if (!refundCategoryId) return;
  invariant(input.type === "income", "INVALID_REFUND", "Só uma receita pode ser marcada como estorno.");
  const category = await database.query.categories.findFirst({ where: (table, { eq }) => eq(table.id, refundCategoryId) });
  invariant(category, "CATEGORY_NOT_FOUND", "Category does not exist.", 404);
  invariant(!category.isArchived, "CATEGORY_ARCHIVED", "Cannot use an archived category.");
  invariant(
    (category.group === "fixed_expense" || category.group === "variable_expense") && !isPendingCategory(category),
    "INVALID_REFUND_CATEGORY",
    "Escolha a categoria de gasto que recebeu o estorno."
  );
}

/**
 * `allowCreditAccount` is only for rows that already belong to a card: an occurrence of a recurring rule
 * on that card, or an older transaction whose account is not changing.
 */
export async function validateTransactionDependencies(
  input: TransactionValues,
  database: TransactionDb,
  options: { allowCreditAccount?: boolean } = {}
) {
  const categoryId = input.categoryId;
  const [account, category] = await Promise.all([
    database.query.accounts.findFirst({ where: (table, { eq }) => eq(table.id, input.accountId) }),
    categoryId
      ? database.query.categories.findFirst({ where: (table, { eq }) => eq(table.id, categoryId) })
      : Promise.resolve(null),
  ]);

  invariant(account, "ACCOUNT_NOT_FOUND", "Account does not exist.", 404);

  invariant(!account.isArchived, "ACCOUNT_ARCHIVED", "Cannot use an archived account.");
  if (!options.allowCreditAccount) assertNonCreditAccount(account);
  await assertRefund(input, database);
  if (input.type === "expense" && input.fundingSource === "investments") {
    invariant(
      isLiquidAccountType(account.type),
      "INVALID_FUNDING_ACCOUNT",
      "Despesas pagas com investimentos exigem uma conta corrente, poupança ou dinheiro."
    );
  }
  if (!input.categoryId) {
    invariant(
      input.type !== "investment_contribution" && input.type !== "investment_withdrawal",
      "CATEGORY_REQUIRED",
      "Investment movements require a category."
    );
    return;
  }

  invariant(category, "CATEGORY_NOT_FOUND", "Category does not exist.", 404);
  invariant(!category.isArchived, "CATEGORY_ARCHIVED", "Cannot use an archived category.");

  if (input.type === "income") {
    invariant(
      category.group === "income",
      "CATEGORY_TYPE_MISMATCH",
      "Income transactions require an income category."
    );
  }

  if (input.type === "expense") {
    invariant(
      category.group === "fixed_expense" || category.group === "variable_expense",
      "CATEGORY_TYPE_MISMATCH",
      "Expense transactions require a fixed or variable expense category."
    );
  }

  if (isInvestmentMovementType(input.type)) {
    invariant(
      category.group === "investment",
      "CATEGORY_TYPE_MISMATCH",
      "Investment movements require an investment category."
    );
    invariant(
      isLiquidAccountType(account.type),
      "INVALID_INVESTMENT_ACCOUNT",
      "Investment movements require a checking, savings, or cash account."
    );
  }
}

export function shouldCreateInvestmentFundedExpense(values: TransactionValues) {
  const fundingSource = values.fundingSource ?? "account";

  invariant(
    fundingSource === "account" || values.type === "expense",
    "INVALID_FUNDING_SOURCE",
    "A origem Investimentos só pode ser usada em despesas manuais."
  );
  invariant(
    fundingSource !== "investments" || !values.recurringTemplateId,
    "INVALID_FUNDING_SOURCE",
    "Recorrências continuam sendo financiadas pela conta configurada."
  );

  return values.type === "expense" && fundingSource === "investments";
}

export async function investmentCheckpointFlag(
  database: TransactionDb,
  type: TransactionValues["type"],
  transactionDate: string
) {
  if (!isInvestmentMovementType(type)) {
    return true;
  }

  const portfolio = await database.query.investmentPortfolio.findFirst();
  return Boolean(portfolio && transactionDate <= portfolio.checkpointDate);
}
