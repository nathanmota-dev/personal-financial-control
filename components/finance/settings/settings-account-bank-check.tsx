"use client";

import { useFinancialFormatter } from "@/components/finance/privacy/privacy-context";
import type { SettingsAccountBankCheckProps } from "@/lib/interfaces/settings";
import { cn } from "@/lib/utils";
import { formatReadingDate } from "@/lib/utils/bank-reading";

/** The bank's balance next to the app's at the same moment. It only informs: nothing here adjusts the account. */
export function SettingsAccountBankCheck({ check }: SettingsAccountBankCheckProps) {
  const { formatCurrency } = useFinancialFormatter();
  if (!check) return <p className="col-start-2 col-end-[-1] text-xs text-content-muted md:order-6">O banco ainda não informou o saldo desta conta.</p>;
  const values = [
    { label: "App", cents: check.appCents },
    { label: "Banco", cents: check.bankCents },
    { label: "Diferença", cents: check.differenceCents, className: check.differenceCents ? "text-warning" : "text-success" },
  ];
  return (
    <div className="col-start-2 col-end-[-1] rounded-xl bg-surface px-3 py-2.5 md:order-6">
      <dl className="grid grid-cols-1 gap-x-4 gap-y-2 min-[420px]:grid-cols-3">
        {values.map((value) => (
          <div key={value.label} className="min-w-0">
            <dt className="text-[11px] text-content-muted">{value.label}</dt>
            <dd className={cn("text-[13px] font-semibold tabular-nums text-content-strong", value.className)}>{formatCurrency(value.cents)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[11px] leading-4 text-content-muted">{`Saldos comparados em ${formatReadingDate(check.collectedAt)}. O que foi lançado depois não entra.`}</p>
    </div>
  );
}
