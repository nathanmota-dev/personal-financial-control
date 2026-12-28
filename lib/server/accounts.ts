import { eq } from "drizzle-orm";
import { z } from "zod";

import { accountBalances } from "@/lib/account-balance";
import type { AppDb } from "@/lib/db";
import { getFinanceDatabase } from "@/lib/db";
import { accounts,transactions } from "@/lib/db/schema";
import type { FinanceDatabase } from "@/lib/interfaces/database";
import type { TransactionDb } from "@/lib/server/transactions";
import { accountMetrics } from "@/lib/server/balances/account-metrics";
import { readBalanceLedger } from "@/lib/server/balances/readings";
import { invariant } from "@/lib/server/errors";
import { currentTimestamp,serializeTimestamps } from "@/lib/server/finance";

const dayOfMonthSchema = z.number().int().min(1).max(31);

const createAccountSchema = z.object({
  name: z.string().trim().min(1),
  type: z.enum(["checking", "savings", "cash", "credit", "investment"]),
  initialBalanceCents: z.number().int().default(0),
  creditClosingDay: dayOfMonthSchema.optional(),
  creditDueDay: dayOfMonthSchema.optional(),
});

const updateAccountSchema = createAccountSchema.partial().extend({
  id: z.string().uuid(),
});

async function resolveDb(database?: AppDb) {
  return database ?? getFinanceDatabase();
}

function normalizeAccountValues(
  input: z.infer<typeof createAccountSchema>
): {
  name: string;
  type: "checking" | "savings" | "cash" | "credit" | "investment";
  initialBalanceCents: number;
  creditClosingDay: number | null;
  creditDueDay: number;
} {
  if (input.type !== "credit") {
    return {
      ...input,
      creditClosingDay: null,
      creditDueDay: 10,
    };
  }

  return {
    ...input,
    creditClosingDay: input.creditClosingDay ?? null,
    creditDueDay: input.creditDueDay ?? 10,
  };
}

export async function createAccount(input: z.input<typeof createAccountSchema>, database?: AppDb) {
  const db = await resolveDb(database);
  const values = normalizeAccountValues(createAccountSchema.parse(input));

  const [account] = await db
    .insert(accounts)
    .values({
      ...values,
      updatedAt: currentTimestamp(),
    })
    .returning();

  return serializeTimestamps(account);
}

/** One ledger for every account, instead of three reads for each. */
async function withBalances(rows: (typeof accounts.$inferSelect)[], db: FinanceDatabase) {
  const ids = rows.map((row) => row.id);
  const ledger = await readBalanceLedger(db, ids);
  const balances = accountBalances(rows, ledger);
  const metrics = accountMetrics(ids, ledger);

  return rows.map((row) => ({
    ...serializeTimestamps(row),
    currentBalanceCents: balances.get(row.id)!,
    metrics: metrics.get(row.id)!,
  }));
}

export async function listAccounts(
  options?: { includeArchived?: boolean },
  database?: AppDb
) {
  const db = await resolveDb(database);
  const rows = await db.query.accounts.findMany({
    where: options?.includeArchived ? undefined : eq(accounts.isArchived, false),
    orderBy: (table, { asc }) => [asc(table.name)],
  });

  return withBalances(rows, db);
}

export async function getAccountById(id: string, database?: TransactionDb) {
  const db = database ?? await resolveDb();
  const account = await db.query.accounts.findFirst({
    where: eq(accounts.id, id),
  });

  invariant(account, "ACCOUNT_NOT_FOUND", "Account does not exist.", 404);

  return account;
}

export async function getAccountDetails(id: string, database?: AppDb) {
  const db = await resolveDb(database);
  const account = await getAccountById(id, db);

  const [details] = await withBalances([account], db);

  return details;
}

export async function updateAccount(input: z.input<typeof updateAccountSchema>, database?: AppDb) {
  const db = await resolveDb(database);
  const { id, ...values } = updateAccountSchema.parse(input);
  const existing = await getAccountById(id, db);
  const normalized = normalizeAccountValues({
    name: values.name ?? existing.name,
    type: values.type ?? existing.type,
    initialBalanceCents: values.initialBalanceCents ?? existing.initialBalanceCents,
    creditClosingDay: values.creditClosingDay ?? existing.creditClosingDay ?? undefined,
    creditDueDay: values.creditDueDay ?? existing.creditDueDay ?? undefined,
  });

  if (normalized.type === "credit" && existing.type !== "credit") {
    const transaction = await db.query.transactions.findFirst({ where: eq(transactions.accountId, id), columns: { id: true } });
    invariant(!transaction, "ACCOUNT_HAS_TRANSACTIONS", "An account with transactions cannot become a credit card.");
  }

  const [account] = await db
    .update(accounts)
    .set({
      ...normalized,
      updatedAt: currentTimestamp(),
    })
    .where(eq(accounts.id, id))
    .returning();

  return serializeTimestamps(account);
}

export async function archiveAccount(id: string, database?: AppDb) {
  const db = await resolveDb(database);
  await getAccountById(id, db);

  const [account] = await db
    .update(accounts)
    .set({
      isArchived: true,
      updatedAt: currentTimestamp(),
    })
    .where(eq(accounts.id, id))
    .returning();

  return serializeTimestamps(account);
}
