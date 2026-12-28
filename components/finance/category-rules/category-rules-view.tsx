"use client";

import { Search } from "lucide-react";
import { useState } from "react";

import { CategoryRuleRow } from "@/components/finance/category-rules/category-rule-row";
import { DashboardCardIllustration } from "@/components/finance/dashboard-card-illustration";
import { FinanceEmptyState } from "@/components/finance/empty-state";
import { PageHeader } from "@/components/finance/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { BackButton } from "@/components/ui/back-button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import type { CategoryRulesViewProps } from "@/lib/interfaces/components/category-rules";
import { matchesTextSearch } from "@/lib/text-search";

export function CategoryRulesView({ rules, categories, loadError }: CategoryRulesViewProps) {
  const [search, setSearch] = useState("");
  const visible = rules.filter((rule) => matchesTextSearch(`${rule.normalizedDescription} ${rule.categoryName}`, search.trim()));
  return (
    <div className="space-y-6 min-[100.0625rem]:space-y-5">
      <PageHeader
        eyebrow="Configurações"
        title="Regras de categoria"
        description="Dizem a categoria dos próximos lançamentos que o banco enviar. Uma regra nasce quando você muda uma categoria e escolhe “este e os próximos”."
        actions={<BackButton href="/settings" label="Voltar para configurações" />}
      />
      {loadError ? <Alert variant="destructive"><AlertDescription>Não foi possível carregar as regras. Tente novamente.</AlertDescription></Alert> : (
        <section aria-label="Regras" className="relative min-w-0 rounded-[20px] border border-border bg-card px-[22px] pt-5 pb-4">
          <DashboardCardIllustration src="/images/category-tag.webp" />
          <div className="pr-16">
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-semibold leading-[25px]">Regras</h2>
              <Badge variant="outline" className="border-input text-content">{visible.length}</Badge>
            </div>
            <p className="mt-1 max-w-2xl text-xs text-content-muted">Uma regra “igual” vale antes de uma “contém”. Entre as que contêm, vale a de texto mais longo. Receitas e despesas têm regras separadas.</p>
          </div>
          {rules.length ? (
            <>
              <label className="relative mt-5 block">
                <span className="sr-only">Buscar regras</span>
                <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-content-muted" />
                <Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por texto ou categoria" className="h-10 rounded-xl border-border bg-muted/30 pl-10 text-sm" />
              </label>
              {visible.length ? (
                <ul className="mt-3 divide-y divide-border/80">{visible.map((rule) => <CategoryRuleRow key={rule.id} rule={rule} categories={categories} />)}</ul>
              ) : <p className="py-10 text-center text-sm text-content">Nenhuma regra corresponde à busca.</p>}
            </>
          ) : (
            <div className="my-4">
              <FinanceEmptyState title="Nenhuma regra ainda" description="Mude a categoria de um lançamento do banco e escolha “este e os próximos” para criar a primeira." />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
