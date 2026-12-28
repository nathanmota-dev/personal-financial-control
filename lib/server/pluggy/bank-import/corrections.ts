import { eq, inArray } from "drizzle-orm";

import { creditCardBillPayments, pluggyImportLedger, pluggyItems, transactions, transfers } from "@/lib/db/schema";
import type { BankCorrectionCandidate, BankCorrectionLocal, BankImportLedgerEntry, BankImportLocalRow, BankImportScope, BankLedgerBaseline, BankReportedState } from "@/lib/interfaces/pluggy-bank-import";
import type { PluggyAttentionItem } from "@/lib/interfaces/pluggy";
import { bump } from "./scope";

/** Both timestamps are set on insert, so a later one means that the entry was edited. */
const UNTOUCHED_TOLERANCE_MS = 1000;
const BASELINE_BATCH_SIZE = 100;

function transactionLocal(row: BankImportLocalRow): BankCorrectionLocal {
  const isUntouched = row.updatedAt.getTime() - row.createdAt.getTime() < UNTOUCHED_TOLERANCE_MS;
  return { id: row.id, description: row.description, amountCents: row.amountCents, date: row.transactionDate, status: row.status, isUntouched };
}

/** An entry that the user deleted is absent. One that the user moved to another account is found by its id. */
async function loadLocals({ context: { db }, locals }: BankImportScope, entries: BankImportLedgerEntry[]) {
  const idsOf = (table: string) => entries.flatMap((entry) => entry.localTable === table && entry.localId ? [entry.localId] : []);
  const [transferIds, paymentIds] = [idsOf("transfers"), idsOf("credit_card_bill_payments")];
  const movedIds = idsOf("transactions").filter((id) => !locals.has(id));
  const [moved, transferRows, payments] = await Promise.all([
    movedIds.length ? db.query.transactions.findMany({ where: inArray(transactions.id, movedIds) }) : [],
    transferIds.length ? db.query.transfers.findMany({ where: inArray(transfers.id, transferIds) }) : [],
    paymentIds.length ? db.query.creditCardBillPayments.findMany({ where: inArray(creditCardBillPayments.id, paymentIds), with: { transaction: true } }) : [],
  ]);
  const found: BankCorrectionLocal[] = [
    ...idsOf("transactions").flatMap((id) => locals.get(id) ?? []).map(transactionLocal),
    ...moved.map(transactionLocal),
    ...transferRows.map((row) => ({ id: row.id, description: row.description, amountCents: row.amountCents, date: row.transferDate, status: "posted" as const, isUntouched: false })),
    // The payment's transaction is what the user can edit and what moves the balance.
    ...payments.map((row) => ({ ...transactionLocal(row.transaction), id: row.id, isUntouched: false })),
  ];
  return new Map(found.map((local) => [local.id, local]));
}

function hasBaseline(entry: BankImportLedgerEntry, externalAccountId: string) {
  return entry.externalAccountId === externalAccountId && entry.bankAmountCents != null && entry.bankTransactionDate != null;
}

function matchesBaseline(entry: BankImportLedgerEntry, state: BankReportedState, externalAccountId: string) {
  return hasBaseline(entry, externalAccountId)
    && (state.amountCents ?? entry.bankAmountCents) === entry.bankAmountCents
    && (state.transactionDate ?? entry.bankTransactionDate) === entry.bankTransactionDate;
}

/**
 * An entry imported before the bank's values were stored still holds them if nobody edited it.
 * Otherwise a difference may be the user's own edit, so the comparison starts from what the bank reports now.
 */
function startingBaseline({ entry, state }: BankCorrectionCandidate, local: BankCorrectionLocal | undefined, externalAccountId: string): BankLedgerBaseline {
  if (hasBaseline(entry, externalAccountId)) return { bankAmountCents: entry.bankAmountCents!, bankTransactionDate: entry.bankTransactionDate!, externalAccountId };
  if (entry.externalAccountId == null && local?.isUntouched) return { bankAmountCents: local.amountCents, bankTransactionDate: local.date, externalAccountId };
  return { bankAmountCents: state.amountCents, bankTransactionDate: state.transactionDate, externalAccountId };
}

/** Transfers recorded from two linked accounts. They hold one date, which is the debit's. */
function pairedTransferIds({ run }: BankImportScope) {
  const seen = new Set<string>();
  const paired = new Set<string>();
  for (const { localTable, localId } of run.ledger.values()) {
    if (localTable !== "transfers" || !localId) continue;
    (seen.has(localId) ? paired : seen).add(localId);
  }
  return paired;
}

function claim({ run }: BankImportScope, key: string) {
  if (run.listedCorrections.has(key)) return false;
  run.listedCorrections.add(key);
  return true;
}

function flagCorrection(scope: BankImportScope, local: BankCorrectionLocal, reason: PluggyAttentionItem["reason"], bank?: PluggyAttentionItem["bank"]) {
  bump(scope, "bankCorrections");
  return { reason, accountLabel: scope.link.remoteName, description: local.description, date: local.date, amountCents: local.amountCents, ...(bank ? { bank } : {}) };
}

/** A field that the entry already shows is settled and becomes the new baseline. The others keep the old one, so they are listed again. */
function compareEntry(scope: BankImportScope, candidate: BankCorrectionCandidate, local: BankCorrectionLocal | undefined, ignoresDate: boolean) {
  const { state } = candidate;
  const next = startingBaseline(candidate, local, scope.link.externalAccountId);
  // A cancelled entry counts for nothing, but keeps its baseline in case the user restores it.
  if (local?.status === "cancelled") return { next };
  const bank: NonNullable<PluggyAttentionItem["bank"]> = {};
  if (state.amountCents !== null && state.amountCents !== next.bankAmountCents) {
    if (!local || local.amountCents === state.amountCents) next.bankAmountCents = state.amountCents;
    else if (claim(scope, `${local.id}:amount:${state.amountCents}`)) bank.amountCents = state.amountCents;
  }
  if (state.transactionDate !== null && state.transactionDate !== next.bankTransactionDate) {
    if (!local || ignoresDate || local.date === state.transactionDate) next.bankTransactionDate = state.transactionDate;
    else if (claim(scope, `${local.id}:date:${state.transactionDate}`)) bank.date = state.transactionDate;
  }
  return { next, item: local && Object.keys(bank).length ? flagCorrection(scope, local, "bank_entry_changed", bank) : undefined };
}

/**
 * Entries of this bank account, inside the window that was read, that the bank no longer lists.
 * A failed page rejects the whole read before this point, and a disabled link never gets here.
 */
async function missingEntries({ context, link, run }: BankImportScope, reported: Map<string, BankReportedState>) {
  const missing = [...run.ledger.values()].filter((entry) =>
    entry.localId && entry.outcome !== "cancelled" && !reported.has(entry.fingerprint)
    && entry.externalAccountId === link.externalAccountId && entry.bankTransactionDate && entry.bankTransactionDate >= link.cutoffDate);
  if (!missing.length) return [];
  // While the connection is updating or failing, an absent entry proves nothing.
  const item = await context.db.query.pluggyItems.findFirst({ where: eq(pluggyItems.id, link.itemId) });
  return item?.status === "UPDATED" ? missing : [];
}

async function saveBaselines({ context }: BankImportScope, baselines: Map<string, BankLedgerBaseline>) {
  if (!baselines.size) return;
  const entries = [...baselines];
  await context.write((db) => db.transaction(async (tx) => {
    // The remote client sends concurrent statements in one request. One at a time, the first run after an update takes minutes.
    for (let start = 0; start < entries.length; start += BASELINE_BATCH_SIZE) {
      await Promise.all(entries.slice(start, start + BASELINE_BATCH_SIZE).map(([fingerprint, baseline]) =>
        tx.update(pluggyImportLedger).set(baseline).where(eq(pluggyImportLedger.fingerprint, fingerprint))));
    }
  }));
}

/** Lists what the bank changed or removed after importing it. Nothing is changed locally, because the user may have edited the entry. */
export async function reportBankCorrections(scope: BankImportScope, reported: Map<string, BankReportedState>) {
  const { run, link } = scope;
  const candidates = [...reported].flatMap(([fingerprint, state]) => {
    const entry = run.ledger.get(fingerprint);
    return entry && !matchesBaseline(entry, state, link.externalAccountId) ? [{ entry, state }] : [];
  });
  const missing = await missingEntries(scope, reported);
  const locals = await loadLocals(scope, [...candidates.map(({ entry }) => entry), ...missing]);
  const paired = pairedTransferIds(scope);
  const items: PluggyAttentionItem[] = [];
  const baselines = new Map<string, BankLedgerBaseline>();
  for (const candidate of candidates) {
    const { entry, state } = candidate;
    const local = entry.localId ? locals.get(entry.localId) : undefined;
    const { next, item } = compareEntry(scope, candidate, local, state.direction === "CREDIT" && paired.has(entry.localId ?? ""));
    if (item) items.push(item);
    if (next.bankAmountCents !== entry.bankAmountCents || next.bankTransactionDate !== entry.bankTransactionDate || next.externalAccountId !== entry.externalAccountId) baselines.set(entry.fingerprint, next);
  }
  for (const entry of missing) {
    const local = locals.get(entry.localId!);
    if (local?.status === "posted" && claim(scope, `${local.id}:removed`)) items.push(flagCorrection(scope, local, "bank_entry_removed"));
  }
  scope.attention.push(...items.sort((left, right) => right.date.localeCompare(left.date)));
  await saveBaselines(scope, baselines);
}
