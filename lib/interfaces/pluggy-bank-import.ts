import type { pluggyImportLedger, pluggyTransferHolds, transactions, transfers } from "@/lib/db/schema";
import type {
  PluggyAttentionItem,
  PluggyLinkRecord,
  PluggyRemoteTransaction,
  PluggySyncStepContext,
} from "@/lib/interfaces/pluggy";
import type { PluggyCategoryRuleIndex } from "@/lib/interfaces/pluggy-category-rules";

export type PluggyBankClassification =
  | "ordinary"
  | "own_transfer"
  | "card_payment"
  | "investment_contribution"
  | "investment_withdrawal";

export type PluggyDirection = "DEBIT" | "CREDIT";
export type PluggyPaymentData = PluggyRemoteTransaction["paymentData"];

export type PluggyBankRow = {
  fingerprint: string;
  direction: PluggyDirection;
  type: "income" | "expense";
  status: "pending" | "posted";
  amountCents: number;
  transactionDate: string;
  competenceMonth: string;
  description: string;
  operationType: string | null;
  paymentData: PluggyPaymentData;
};

/** Names are normalized and the CPF holds digits only. */
export type PluggyOwnIdentity = { names: string[]; cpf: string | null };

type LedgerRow = typeof pluggyImportLedger.$inferSelect;
export type BankLedgerBaseline = Pick<LedgerRow, "bankAmountCents" | "bankTransactionDate" | "externalAccountId">;
export type BankImportLedgerEntry = Pick<LedgerRow, "fingerprint" | "outcome" | "localTable" | "localId"> & Partial<BankLedgerBaseline>;
export type BankImportLocalRow = typeof transactions.$inferSelect;
export type BankImportParkedTransfer = Pick<typeof transfers.$inferSelect, "id" | "fromAccountId" | "toAccountId" | "amountCents" | "transferDate">;
/** The bank's own values of a transfer that the user changed before its other side arrived. */
export type BankImportHeldTransfer = typeof pluggyTransferHolds.$inferSelect;
export type BankImportOwnLeg = { accountId: string; row: PluggyBankRow };
/** What the bank reports about a record, including one that cannot be imported. A null value cannot be compared. */
export type BankReportedState = { amountCents: number | null; transactionDate: string | null; direction: PluggyDirection | null };
export type BankImportRows = { rows: PluggyBankRow[]; fingerprints: Set<string>; reported: Map<string, BankReportedState>; ignored: number };
/** The local record behind a ledger entry, whichever table holds it. */
export type BankCorrectionLocal = { id: string; description: string; amountCents: number; date: string; status: BankImportLocalRow["status"]; isUntouched: boolean };
export type BankCorrectionCandidate = { entry: BankImportLedgerEntry; state: BankReportedState };

/** Shared by every linked account of a run, so a dry run plans the same outcome as a real one. */
export type BankImportRunState = {
  identity: PluggyOwnIdentity;
  otherOwnAccountId: string | null;
  investmentCategoryId: string | null;
  categoryRules: PluggyCategoryRuleIndex;
  links: PluggyLinkRecord[];
  ledger: Map<string, BankImportLedgerEntry>;
  parkedTransfers: BankImportParkedTransfer[];
  heldTransfers: BankImportHeldTransfer[];
  ownLegs: Map<string, Promise<BankImportOwnLeg[]>>;
  /** Per connection: whether it reports investment positions linked to holdings. */
  trackedItems: Map<string, Promise<boolean>>;
  /** Corrections already listed in this run, because both sides of an own transfer can report the same one. */
  listedCorrections: Set<string>;
};

export type BankImportScope = {
  context: PluggySyncStepContext;
  link: PluggyLinkRecord;
  run: BankImportRunState;
  locals: Map<string, BankImportLocalRow>;
  replaceable: BankImportLocalRow[];
  remoteFingerprints: Set<string>;
  claimed: Set<string>;
  counts: Record<string, number>;
  attention: PluggyAttentionItem[];
};

