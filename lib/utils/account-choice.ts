import type { AccountChoice } from "@/lib/interfaces/finance-utils";

export function isLiquidAccount(account: AccountChoice) {
  return ["checking", "savings", "cash"].includes(account.type);
}

export function selectAccountId(
  accounts: AccountChoice[],
  liquidOnly: boolean,
  currentAccountId?: string,
) {
  const available = liquidOnly ? accounts.filter(isLiquidAccount) : accounts;
  return available.find((account) => account.id === currentAccountId)?.id ?? available[0]?.id ?? "";
}

/**
 * Keeps the value a record already has as an option, even when it was archived since then.
 * Without it the field looks empty and the browser submits the first option in its place.
 */
export function withCurrentOption<T extends { id: string; name: string }>(options: T[], current: { id: string; name: string } | null | undefined): Array<T | { id: string; name: string }> {
  return !current || options.some((option) => option.id === current.id) ? options : [...options, current];
}
