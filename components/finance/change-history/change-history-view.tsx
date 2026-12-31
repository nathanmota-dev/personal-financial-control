"use client";

import Link from "next/link";

import { ChangeHistoryFilters } from "@/components/finance/change-history/change-history-filters";
import { ChangeHistoryRow } from "@/components/finance/change-history/change-history-row";
import { FinanceEmptyState } from "@/components/finance/empty-state";
import { PageHeader } from "@/components/finance/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { BackButton } from "@/components/ui/back-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { changeHistoryHref } from "@/lib/change-history-filters";
import type { ChangeHistoryViewProps } from "@/lib/interfaces/components/change-history";

export function ChangeHistoryView({ history, filters, loadError }: ChangeHistoryViewProps) {
  const { changes, total, page, pageCount } = history;
  return (
    <div className="space-y-6 min-[100.0625rem]:space-y-5">
      <PageHeader
        eyebrow="Configurações"
        title="Histórico de alterações"
        description="O que mudou em lançamentos, transferências e compras no cartão. O que o banco cria na sincronização não aparece aqui; o que ela altera ou exclui, sim."
        actions={<BackButton href="/settings" label="Voltar para configurações" />}
      />
      {loadError ? <Alert variant="destructive"><AlertDescription>Não foi possível carregar o histórico. Tente novamente.</AlertDescription></Alert> : (
        <section aria-label="Alterações" className="min-w-0 overflow-hidden rounded-[20px] border border-border bg-card">
          <div className="flex items-center gap-3 px-[22px] pt-5">
            <h2 className="text-lg font-semibold leading-[25px]">Alterações</h2>
            <Badge variant="outline" className="border-input text-content">{total}</Badge>
          </div>
          <ChangeHistoryFilters filters={filters} />
          {changes.length ? (
            <ul className="divide-y divide-border/80">{changes.map((change) => <ChangeHistoryRow key={change.id} change={change} />)}</ul>
          ) : (
            <div className="px-[22px] py-6">
              <FinanceEmptyState title="Nenhuma alteração encontrada" description="As próximas criações, edições e exclusões aparecem aqui." />
            </div>
          )}
          {pageCount > 1 ? (
            <nav aria-label="Páginas do histórico" className="flex items-center justify-between gap-3 border-t border-border px-[22px] py-4">
              {page > 1 ? <Button asChild variant="outline" size="sm"><Link href={changeHistoryHref({ ...filters, page: page - 1 })}>Mais recentes</Link></Button> : <span />}
              <span className="text-xs text-content-muted">{`Página ${page} de ${pageCount}`}</span>
              {page < pageCount ? <Button asChild variant="outline" size="sm"><Link href={changeHistoryHref({ ...filters, page: page + 1 })}>Mais antigas</Link></Button> : <span />}
            </nav>
          ) : null}
        </section>
      )}
    </div>
  );
}
