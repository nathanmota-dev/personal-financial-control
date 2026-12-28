import type { changeHistory, changeHistoryActions, changeHistoryEntities, changeHistoryOrigins } from "@/lib/db/schema";

export type ChangeEntity = (typeof changeHistoryEntities)[number];
export type ChangeAction = (typeof changeHistoryActions)[number];
export type ChangeOrigin = (typeof changeHistoryOrigins)[number];
export type ChangeHistoryRow = typeof changeHistory.$inferSelect;

/** Carried by the async context of an operation, so the database layer knows who is writing. */
export type ChangeContext = {
  origin: ChangeOrigin;
  isDisabled?: boolean;
  /** Set while undoing: the first change written to this record is the undo of `changeId`. */
  undo?: { changeId: string; entityId: string; isRecorded: boolean };
};

type ChangeRow = Record<string, unknown>;
export type CapturedChange = { before: ChangeRow | null; after: ChangeRow | null };

/** What a deleted transaction was attached to. Those rows disappear with it. */
export type DeletedTransactionLinks = {
  occurrences: Array<{ recurringTemplateId: string; competenceMonth: string; kind: "auto" | "manual" | "dismissed" }>;
  isFunded: boolean;
  isBillPayment: boolean;
};

export type ChangeSnapshot = Record<string, string | number | boolean | null> & { id: string };
/** The previous value of a deleted transaction also keeps what it was attached to. */
export type DeletedTransactionSnapshot = { links?: DeletedTransactionLinks };
