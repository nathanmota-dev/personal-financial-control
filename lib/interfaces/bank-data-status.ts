/** Freshness of the bank data and what the last sync left for the user to check. Null when no bank is linked. */
export type BankDataStatus = {
  /** Oldest collection among the linked banks: everything shown is at least this recent. */
  collectedAt: string | null;
  isStale: boolean;
  attentionCount: number;
  /** The run keeps a limited list, so the real number may be higher. */
  isAttentionCapped: boolean;
};

export type BankDataStatusNoticeProps = { status: BankDataStatus };
