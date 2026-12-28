import { Landmark, TriangleAlert } from "lucide-react";
import Link from "next/link";

import type { BankDataStatusNoticeProps } from "@/lib/interfaces/bank-data-status";
import { formatReadingDate } from "@/lib/utils/bank-reading";
import { cn } from "@/lib/utils";

const SYNC_HREF = "/settings?tab=open-finance";

function attentionLabel(count: number, isCapped: boolean) {
  if (isCapped) return `${count} ou mais itens do banco precisam de atenção`;
  return count === 1 ? "1 item do banco precisa de atenção" : `${count} itens do banco precisam de atenção`;
}

/** How recent the bank data is, and what the last sync could not settle alone. */
export function BankDataStatusNotice({ status }: BankDataStatusNoticeProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-xs">
      <p className={cn("flex items-center gap-2", status.isStale ? "text-warning" : "text-content")}>
        <Landmark aria-hidden className="size-4 shrink-0" />
        <span>{status.collectedAt ? `Dados do banco atualizados em ${formatReadingDate(status.collectedAt)}` : "Um dos bancos ainda não enviou dados"}</span>
      </p>
      {status.attentionCount ? (
        <Link href={SYNC_HREF} className="flex items-center gap-2 rounded-lg border border-warning/25 bg-warning/10 px-3 py-2 font-medium text-content-strong transition-colors hover:bg-warning/20">
          <TriangleAlert aria-hidden className="size-4 shrink-0 text-warning" />
          <span>{attentionLabel(status.attentionCount, status.isAttentionCapped)}</span>
          <span className="text-brand">Ver itens</span>
        </Link>
      ) : null}
    </div>
  );
}
