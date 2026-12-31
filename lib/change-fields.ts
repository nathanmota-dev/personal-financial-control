import type { ChangeEntity } from "@/lib/interfaces/change-history";

/** What a person can recognize as a change. A write that touches none of these is not recorded. */
export const changeFields = {
  transaction: ["type", "status", "amountCents", "transactionDate", "competenceMonth", "description", "accountId", "categoryId", "refundCategoryId", "notes"],
  transfer: ["amountCents", "transferDate", "competenceMonth", "description", "fromAccountId", "toAccountId"],
  credit_card_charge: ["kind", "totalAmountCents", "installmentCount", "purchaseDate", "firstInvoiceMonth", "description", "accountId", "categoryId", "notes"],
} as const satisfies Record<ChangeEntity, readonly string[]>;

/** Forms send an empty note where the stored one is null. Both mean "nothing". */
const comparable = (value: unknown) => value === "" || value === undefined ? null : value;

export function changedFields(entity: ChangeEntity, before: Record<string, unknown> | null, after: Record<string, unknown> | null) {
  return changeFields[entity].filter((field) => comparable(before?.[field]) !== comparable(after?.[field]));
}
