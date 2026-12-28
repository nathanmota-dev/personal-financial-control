import type { BalanceForecast } from "@/lib/interfaces/balance-forecast";
import type { ProjectionStatus } from "@/lib/interfaces/projected-balance";

export type SpendingCapacityOverBudget = { categoryName: string; limitCents: number; committedCents: number };

export type SpendingCapacityInvoice = { accountName: string; invoiceMonth: string; /** What is still unpaid. */ openAmountCents: number; dueDate: string; isEstimate: boolean };

/** Everything needed to answer "can I still spend this month?" with numbers the app already calculates elsewhere. */
export type SpendingCapacity = {
  today: string;
  month: string;
  /** Projection from today until the next income (or the end of the month when none is known). */
  projection: {
    status: ProjectionStatus;
    endDate: string;
    balanceNowCents: number;
    minimumProjectedBalanceCents: number;
    minimumProjectedBalanceDate: string;
    finalProjectedBalanceCents: number;
    availablePerDayCents: number;
    nextIncomeDate: string | null;
    firstNegativeDate: string | null;
    alerts: string[];
  };
  /** The dashboard's "Saldo previsto" for the end of `month`. */
  forecast: BalanceForecast;
  budget: { limitTotalCents: number; committedCents: number; overBudget: SpendingCapacityOverBudget[] };
  invoices: { totalOpenCents: number; items: SpendingCapacityInvoice[] };
};
