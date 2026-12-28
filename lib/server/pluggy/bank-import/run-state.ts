import type { AppDb } from "@/lib/db";
import type { BankImportOwnLeg, BankImportParkedTransfer, BankImportRows, BankImportRunState, BankImportScope, BankReportedState } from "@/lib/interfaces/pluggy-bank-import";
import type { PluggyLinkRecord, PluggySyncStepContext } from "@/lib/interfaces/pluggy";
import { loadCategoryRuleIndex } from "../category-rules";
import { classifyBankTransaction } from "../classify-bank-transaction";
import { bankFingerprint, bankReportedState, mapBankTransaction } from "../mappers/bank-transaction";
import { loadOwnIdentityForImport } from "../own-identity";

const runs = new WeakMap<PluggySyncStepContext, Promise<BankImportRunState>>();

async function investmentCategoryId(db: AppDb) {
  const rows = await db.query.categories.findMany();
  const usable = rows.filter((category) => category.group === "investment" && !category.isArchived);
  return (usable.find((category) => category.name === "Investimentos") ?? usable[0])?.id ?? null;
}

async function parkedTransfers(db: AppDb, ledgerIds: Set<string>, otherOwnAccountId: string | null): Promise<BankImportParkedTransfer[]> {
  if (!otherOwnAccountId || !ledgerIds.size) return [];
  const rows = await db.query.transfers.findMany();
  return rows.filter((row) => ledgerIds.has(row.id) && (row.fromAccountId === otherOwnAccountId || row.toAccountId === otherOwnAccountId));
}

async function loadRunState({ db }: PluggySyncStepContext): Promise<BankImportRunState> {
  const [own, links, ledgerRows, categoryId, categoryRules, heldTransfers] = await Promise.all([
    loadOwnIdentityForImport(db),
    db.query.pluggyAccountLinks.findMany(),
    db.query.pluggyImportLedger.findMany(),
    investmentCategoryId(db),
    loadCategoryRuleIndex(db),
    db.query.pluggyTransferHolds.findMany(),
  ]);
  // A held transfer is matched by what the bank reported, never by the values the user gave it.
  const heldIds = new Set(heldTransfers.map((hold) => hold.transferId));
  const transferIds = new Set(ledgerRows.flatMap((row) => row.localTable === "transfers" && row.localId && !heldIds.has(row.localId) ? [row.localId] : []));
  return {
    ...own,
    investmentCategoryId: categoryId,
    categoryRules,
    links: links.filter((link) => link.isEnabled && link.kind === "bank"),
    ledger: new Map(ledgerRows.map((row) => [row.fingerprint, row])),
    parkedTransfers: await parkedTransfers(db, transferIds, own.otherOwnAccountId),
    heldTransfers,
    ownLegs: new Map(),
    trackedItems: new Map(),
    listedCorrections: new Set(),
  };
}

export function bankImportRunState(context: PluggySyncStepContext) {
  if (!runs.has(context)) runs.set(context, loadRunState(context));
  return runs.get(context)!;
}

/** A record listed twice with different values has no single value to compare. */
function mergeReported(previous: BankReportedState | undefined, next: BankReportedState): BankReportedState {
  if (!previous) return next;
  return {
    amountCents: previous.amountCents === next.amountCents ? next.amountCents : null,
    transactionDate: previous.transactionDate === next.transactionDate ? next.transactionDate : null,
    direction: next.direction,
  };
}

/** `fingerprints` includes rows before the cutoff, because those still exist at the bank. */
export async function readBankRows(context: PluggySyncStepContext, link: PluggyLinkRecord): Promise<BankImportRows> {
  const rows = [];
  const fingerprints = new Set<string>();
  const reported = new Map<string, BankReportedState>();
  let ignored = 0;
  for (const remote of await context.remoteTransactions(link)) {
    const row = mapBankTransaction(remote);
    const fingerprint = bankFingerprint(remote);
    reported.set(fingerprint, mergeReported(reported.get(fingerprint), bankReportedState(remote)));
    if (row) fingerprints.add(row.fingerprint);
    if (row && row.transactionDate >= link.cutoffDate) rows.push(row);
    else ignored++;
  }
  rows.sort((left, right) => left.transactionDate.localeCompare(right.transactionDate) || left.fingerprint.localeCompare(right.fingerprint));
  return { rows, fingerprints, reported, ignored };
}

/** An account that cannot be read offers no partner here; its own step reports that failure. */
export function ownTransferLegs(scope: BankImportScope, link: PluggyLinkRecord): Promise<BankImportOwnLeg[]> {
  const { context, run } = scope;
  if (!run.ownLegs.has(link.id)) {
    run.ownLegs.set(link.id, readBankRows(context, link)
      .then(({ rows }) => rows
        .filter((row) => row.status === "posted" && classifyBankTransaction(row, run.identity) === "own_transfer")
        .map((row) => ({ accountId: link.accountId, row })))
      .catch(() => []));
  }
  return run.ownLegs.get(link.id)!;
}
