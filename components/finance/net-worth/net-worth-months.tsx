import type { NetWorthMonthsProps } from "@/lib/interfaces/net-worth";

import { NetWorthMonthRow } from "./net-worth-month-row";

export function NetWorthMonths({ points }: NetWorthMonthsProps) {
  const rows = points.map((point, index) => ({ point, previous: points[index - 1] })).reverse();
  return (
    <section aria-label="Detalhe por mês" className="@container min-w-0 rounded-[20px] border border-border bg-card px-[22px] pt-5 pb-4">
      <h2 className="text-lg font-semibold leading-[25px] text-content-strong">Detalhe por mês</h2>
      <p className="mt-1 text-xs text-content-muted">Contas mais investimentos, menos faturas em aberto no fim do mês</p>
      <ul className="mt-3 divide-y divide-border">
        {rows.map((row) => <NetWorthMonthRow key={row.point.month} {...row} />)}
      </ul>
    </section>
  );
}
