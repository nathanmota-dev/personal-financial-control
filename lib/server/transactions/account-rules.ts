import type { AccountType } from "@/lib/db/schema";
import { invariant } from "@/lib/server/errors";

/** Card spending belongs in card purchases, so common transactions need any other account type. */
export function assertNonCreditAccount(account: { type: AccountType }) {
  invariant(
    account.type !== "credit",
    "ACCOUNT_TYPE_MISMATCH",
    "Common transactions cannot use a credit card account. Record a card purchase instead."
  );
}
