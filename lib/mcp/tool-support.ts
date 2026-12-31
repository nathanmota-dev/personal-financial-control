import { categoryScopes } from "@/lib/category-scope";
import type { AppDb } from "@/lib/db";
import { runWithChangeOrigin } from "@/lib/db/change-origin";
import { replicaError } from "@/lib/db/replica-errors";
import { getAccountById } from "@/lib/server/accounts";
import { DomainError } from "@/lib/server/errors";
import {
getTransactionById
} from "@/lib/server/transactions";
import { assertNonCreditAccount } from "@/lib/server/transactions/account-rules";
import { logUnexpectedError } from "@/lib/server/unexpected-error";
import { z,ZodError } from "zod";

export const instructions = `Use list_finance_references before writing so account and category UUIDs are valid. Dates use ISO YYYY-MM-DD and competence/invoice months use YYYY-MM. Monetary values are integer cents. For PDF imports, call one create tool per source line and use a stable idempotency key in the format origem:periodo:linha. Ask the human for confirmation before deletion; delete tools also require confirm=true. Common transactions only support income/expense on non-credit accounts. Card purchases and adjustments must use the credit-card tools. The category flagged isPending ("A classificar") is a placeholder for records not classified yet: never choose it. To categorize bank-synced records, prefer list_pending_categories and apply_pending_category, which categorize a whole group at once. A category change never creates a rule for future entries unless you pass categoryScope="future": do that only when the human asked for it, and never on your own for a Pix or TED, because the same person can be paid for different reasons; for other records, find them with uncategorized=true on the listing tools and change categoryId one by one. Changing only a card charge's category keeps its installments and works even on a paid bill. Create a category only when none of the existing ones fits. Mark money that gives back an expense with refundCategoryId instead of leaving it as income; interest and yield stay income. For questions about totals ("how much did I spend on groceries?"), use get_spending_summary instead of adding listed records yourself; it counts like the reports page. Use get_budget_overview for limits and get_credit_card_invoices for invoice totals. For "can I still spend this month?" use get_spending_capacity. Use get_emergency_reserve for reserve savings and get_investment_overview for investments. Distinguish portfolioCents from totalCents, which already includes the reserve.`;

export const readAnnotations = { readOnlyHint: true, openWorldHint: false } as const;

export const createAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

export const destructiveAnnotations = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: false,
} as const;

export function success(data: unknown) {
  const structuredContent = { ok: true, data };
  return {
    content: [{ type: "text" as const, text: JSON.stringify(structuredContent) }],
    structuredContent,
  };
}

export function failure(error: unknown) {
  error = replicaError(error) ?? error;
  const body = error instanceof DomainError
    ? { code: error.code, message: error.message }
    : error instanceof ZodError
      ? { code: "VALIDATION_ERROR", message: "Invalid tool input.", issues: error.issues }
      : { code: "INTERNAL_ERROR", message: "The operation could not be completed." };
  if (body.code === "INTERNAL_ERROR") logUnexpectedError("mcp", error);
  const structuredContent = { ok: false, ...body };
  return {
    content: [{ type: "text" as const, text: JSON.stringify(structuredContent) }],
    structuredContent,
    isError: true,
  };
}

export function handler<T>(callback: (input: T) => Promise<unknown>) {
  return async (input: T) => {
    try {
      return success(await runWithChangeOrigin("mcp", () => callback(input)));
    } catch (error) {
      return failure(error);
    }
  };
}

export async function requireNonCreditAccount(accountId: string, database?: AppDb) {
  const account = await getAccountById(accountId, database);
  assertNonCreditAccount(account);
  return account;
}

export async function requireCommonTransaction(id: string, database?: AppDb) {
  const transaction = await getTransactionById(id, database);
  if (transaction.type !== "income" && transaction.type !== "expense") {
    throw new DomainError("TRANSACTION_OUT_OF_SCOPE", "Only income and expense transactions are available through MCP.");
  }
  await requireNonCreditAccount(transaction.accountId, database);
  return transaction;
}

export const categoryScopeField = z.enum(categoryScopes).optional()
  .describe("single (default) changes only these records; future also creates or updates the rule for the next bank entries with the same description.");

/** The scope says how far a new category goes, so alone it changes nothing. */
export const changesSomething = (values: object) =>
  Object.entries(values).some(([key, value]) => key !== "id" && key !== "categoryScope" && value !== undefined);

export const nothingChanged = { message: "At least one field must be changed." };

export const transactionFields = {
  accountId: z.string().uuid(),
  categoryId: z.string().uuid().nullable().optional(),
  type: z.enum(["income", "expense"]),
  status: z.enum(["pending", "posted", "cancelled"]).optional(),
  amountCents: z.number().int().positive(),
  transactionDate: z.string(),
  competenceMonth: z.string(),
  description: z.string().trim().min(1),
  notes: z.string().trim().optional(),
  refundCategoryId: z.string().uuid().nullable().optional()
    .describe("Only for income: the expense category this money gives back. It then lowers that spending and stops counting as income. null removes the mark."),
};

export const chargeFields = {
  accountId: z.string().uuid(),
  categoryId: z.string().uuid(),
  description: z.string().trim().min(1),
  purchaseDate: z.string(),
  totalAmountCents: z.number().int().refine((value) => value !== 0, "Amount cannot be zero."),
  installmentCount: z.number().int().min(1).max(60),
  kind: z.enum(["purchase", "adjustment"]),
  notes: z.string().trim().nullable().optional(),
  firstInvoiceMonth: z.string().optional(),
};
