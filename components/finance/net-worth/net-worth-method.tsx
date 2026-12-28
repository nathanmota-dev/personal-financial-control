import type { NetWorthMethodProps } from "@/lib/interfaces/net-worth";
import { formatReadingDate } from "@/lib/utils/bank-reading";

export function NetWorthMethod({ source }: NetWorthMethodProps) {
  return (
    <section aria-label="Como é calculado" className="min-w-0 rounded-[20px] border border-border bg-card p-[23px] min-[100.0625rem]:p-5">
      <h2 className="text-sm font-semibold text-content-strong">Como é calculado</h2>
      <ul className="mt-3 divide-y divide-border text-[13px] leading-5 text-content [&>li]:py-2.5">
        <li>{source.collectedAt ? `As contas partem do saldo do banco de ${formatReadingDate(source.collectedAt)}, mais o que foi lançado depois.` : "As contas usam o saldo calculado pelos lançamentos do app."}</li>
        {source.collectedAt && source.bankAccountCount < source.accountCount ? <li>Contas sem saldo do banco usam o calculado pelos lançamentos do app.</li> : null}
        <li>Os investimentos usam o valor registrado em cada mês. A reserva já faz parte deles e entra uma vez só.</li>
        <li>As faturas somam o que ainda não foi pago, sem as parcelas dos meses seguintes.</li>
        <li>Um mês sem registro de investimento não tem total: o valor daquela época não é conhecido.</li>
      </ul>
    </section>
  );
}
