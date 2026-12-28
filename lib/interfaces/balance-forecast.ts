import type { BalanceSource } from "@/lib/interfaces/account-balance";

/** From today's balance to the end of the month. Every amount except `otherCents` is positive. */
export type OpenBalanceForecast = {
  state: "open";
  today: string;
  endDate: string;
  currentCents: number;
  incomeCents: number;
  /** Recurring expenses still unpaid and due from today on. */
  billsCents: number;
  /** What is still unpaid of the card invoices due in the period. */
  invoicesCents: number;
  /** Signed effect of everything else already scheduled: single entries and transfers with other accounts. */
  otherCents: number;
  finalCents: number;
  /** Planned contributions left out of the forecast. */
  excludedInvestmentCents: number;
  source: BalanceSource;
};

/** The month is over, so nothing is estimated: the balance its entries lead to. */
export type ClosedBalanceForecast = { state: "closed"; endDate: string; balanceCents: number };

/** `no_accounts`: nothing to add up. `no_history`: no entry up to that month. `too_far`: beyond the projection limit. */
export type EmptyBalanceForecast = { state: "no_accounts" | "no_history" | "too_far"; endDate: string };

export type BalanceForecast = OpenBalanceForecast | ClosedBalanceForecast | EmptyBalanceForecast;
