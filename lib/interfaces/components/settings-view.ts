import type { AccountBankInfo } from "@/lib/interfaces/account-balance";
import type { SecuritySettingsProps } from "@/lib/interfaces/local-auth";

export type AccountRow = {
  id: string;
  name: string;
  type: "checking" | "savings" | "cash" | "credit" | "investment";
  initialBalanceCents: number;
  currentBalanceCents: number;
  creditClosingDay: number | null;
  creditDueDay: number;
  isArchived: boolean;
};

export type CategoryRow = {
  id: string;
  name: string;
  group: "income" | "fixed_expense" | "variable_expense" | "investment";
  isArchived: boolean;
};

export type SettingsViewProps = {
  accounts: AccountRow[];
  bankInfo?: Record<string, AccountBankInfo>;
  categories: CategoryRow[];
  security?: SecuritySettingsProps;
  openFinance?: { configured: boolean };
  /** Shows the AI tab. Its data is loaded by the tab itself, so the API key never passes through the page. */
  ai?: boolean;
  reserveProjection?: import("@/lib/interfaces/investments").InvestmentProjection | null;
  initialTab?: string;
};
