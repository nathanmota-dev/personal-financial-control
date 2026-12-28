"use client";

import { useFinancialFormatter } from "@/components/finance/privacy/privacy-context";
import { DELETED_REFERENCE } from "@/lib/change-field-labels";
import { formatDateLabel, formatMonthLabel } from "@/lib/finance-ui";
import type { ChangeValueProps } from "@/lib/interfaces/components/change-history";

export function ChangeValue({ kind, value }: ChangeValueProps) {
  const { formatCurrency } = useFinancialFormatter();
  if (value === null) return <span>vazio</span>;
  if (kind === "money") return <span>{formatCurrency(Number(value))}</span>;
  if (kind === "date") return <span>{formatDateLabel(String(value))}</span>;
  if (kind === "month") return <span>{formatMonthLabel(String(value))}</span>;
  if (kind === "text" && value !== DELETED_REFERENCE) return <span data-user-content className="break-words">{value}</span>;
  return <span>{value}</span>;
}
