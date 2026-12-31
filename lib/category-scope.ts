import type { CategoryScope } from "@/lib/interfaces/category-scope";
import type { TransactionRow } from "@/lib/interfaces/transactions";

export const categoryScopes = ["single", "future"] as const;

const PERSON_TRANSFER = /(?:^|[^A-Z])(?:PIX|TED|DOC|TEV|TRANSF|TRANSFERENCIAS?)(?![A-Z])/;

/** The bank's text is the only sign that the app keeps of a Pix, TED or similar transfer. */
export function isPersonTransfer(description: string) {
  return PERSON_TRANSFER.test(description.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase());
}

/** The form only has the field when it asked the question. */
export function chosenCategoryScope(formData: FormData): { categoryScope?: CategoryScope } {
  const categoryScope = formData.get("categoryScope");
  return categoryScope ? { categoryScope: categoryScope as CategoryScope } : {};
}

export function isBankImported(importFingerprint: string | null | undefined) {
  return Boolean(importFingerprint?.startsWith("pluggy:"));
}

/** The same person can be paid for different reasons, so a transfer starts as a one-time choice. */
export function defaultCategoryScope(descriptions: string[]): CategoryScope {
  return descriptions.some(isPersonTransfer) ? "single" : "future";
}

/** Investments keep their own category, and a refund counts in the category of the expense. */
export function canChangeInBulk(row: Pick<TransactionRow, "type" | "refundCategoryId" | "isGeneratedByFunding">) {
  return (row.type === "income" || row.type === "expense") && !row.refundCategoryId && !row.isGeneratedByFunding;
}
