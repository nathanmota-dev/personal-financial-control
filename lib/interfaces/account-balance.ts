import type { accounts, transactions, transfers } from "@/lib/db/schema";

export type BalanceAccount = Pick<typeof accounts.$inferSelect, "id" | "initialBalanceCents">;
export type BalanceEntry = Pick<typeof transactions.$inferSelect, "accountId" | "type" | "status" | "amountCents" | "transactionDate" | "importFingerprint" | "createdAt">;
export type BalanceTransfer = Pick<typeof transfers.$inferSelect, "fromAccountId" | "toAccountId" | "amountCents" | "transferDate" | "createdAt">;

export type BalanceLedger = { transactions: BalanceEntry[]; transfers: BalanceTransfer[] };

/** What a movement tells about when it happened, whichever table it comes from. */
export type BalanceMovement = { accountId: string; date: string; createdAt: Date; isFromBank: boolean; isInvestment: boolean };

/** Decides which movements count. Without one, every posted movement does. */
export type BalanceFilter = (movement: BalanceMovement) => boolean;

/** Last balance the bank reported for an app account, summed when several bank accounts feed it. */
export type BankReading = {
  balanceCents: number;
  collectedAt: Date;
  savedAt: Date;
  /** Calendar day of `collectedAt` in Brazil. */
  day: string;
};

/** Where today's balance comes from: how many of the accounts start from a bank reading, and the oldest of those readings. */
export type BalanceSource = { accountCount: number; bankAccountCount: number; collectedAt: string | null };

/** The app balance is taken at the reading, so entries made after it are not reported as a difference. */
export type BankBalanceCheck = {
  bankCents: number;
  appCents: number;
  differenceCents: number;
  collectedAt: string;
};

export type AccountBankInfo = {
  /** Fed by a bank connection, so a missing `check` means the bank has not reported a balance yet. */
  isLinked: boolean;
  check: BankBalanceCheck | null;
  /** "Outras contas próprias": only a transfer destination, left out of every total. */
  isTransferDestination: boolean;
};
