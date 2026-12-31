import type { Select } from "@/components/ui/select";
import type {
CreditCardCategoryOption,
CreditCardChargeForEdit,
} from "@/lib/interfaces/credit-card";
import type { ComponentProps,ReactNode } from "react";

export type MoneyInputProps = Omit<
  ComponentProps<"input">,
  "type" | "defaultValue" | "value"
> & {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
};
export type FormSelectProps = ComponentProps<typeof Select> & {
  id?: string;
  className?: string;
  placeholder?: string;
  "aria-label"?: string;
};
export type AccountRow = {
  id: string;
  name: string;
  type: "checking" | "savings" | "cash" | "credit" | "investment";
  initialBalanceCents: number;
  creditClosingDay: number | null;
  creditDueDay: number;
};
export type CategoryRow = {
  id: string;
  name: string;
  group: "income" | "fixed_expense" | "variable_expense" | "investment";
  description?: string | null;
};
export type AccountSetupDialogProps = {
  account?: AccountRow;
  trigger?: ReactNode;
  commandId?: string | null;
  defaultType?: AccountRow["type"];
  /** Restricts the account type select; the first type is the default for a new account. */
  allowedTypes?: AccountRow["type"][];
};
export type CategorySetupDialogProps = {
  category?: CategoryRow;
  trigger?: ReactNode;
  commandId?: string | null;
};
export type SetupCalloutProps = { title: string; description: string };
export type CreditCardPurchaseDialogProps = {
  accountId: string;
  categories: CreditCardCategoryOption[];
  month: string;
  disabled?: boolean;
  charge?: CreditCardChargeForEdit;
  trigger?: ReactNode;
  commandId?: string | null;
};
export type CreditCardCategoryFieldsProps = Pick<CreditCardPurchaseDialogProps, "charge" | "categories"> & { defaultCategoryId: string };
export type StatusDotBadgeProps = {
  children: ReactNode;
  tone: string;
  className?: string;
};

export type FinanceFieldProps = {
  label: string;
  children: ReactNode;
  className?: string;
};

/** Amount input shown large at the top of a form dialog, as the hero value of the entry. */
export type DialogAmountFieldProps = {
  id?: string;
  name: string;
  label: string;
  defaultValue?: string;
  placeholder?: string;
  required?: boolean;
  className?: string;
};
