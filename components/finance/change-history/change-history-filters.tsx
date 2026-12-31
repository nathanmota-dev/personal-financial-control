"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";

import { FilterSelect } from "@/components/finance/transaction-filters";
import { Button } from "@/components/ui/button";
import { changeEntityLabels, changeOriginLabels } from "@/lib/change-field-labels";
import { changeHistoryHref } from "@/lib/change-history-filters";
import type { ChangeHistoryFilters as Filters } from "@/lib/interfaces/change-history";
import type { ChangeHistoryFiltersProps } from "@/lib/interfaces/components/change-history";

const optionsOf = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));

export function ChangeHistoryFilters({ filters }: ChangeHistoryFiltersProps) {
  const router = useRouter();
  const apply = (next: Partial<Filters>) => router.replace(changeHistoryHref({ ...filters, ...next, page: 1 }));
  return (
    <div role="group" aria-label="Filtros" className="flex flex-wrap items-center gap-3 border-b border-border px-[22px] py-5">
      <FilterSelect value={filters.entityType} emptyLabel="Todos os registros" options={optionsOf(changeEntityLabels)} onValueChange={(value) => apply({ entityType: value as Filters["entityType"] })} />
      <FilterSelect value={filters.origin} emptyLabel="Todas as origens" options={optionsOf(changeOriginLabels)} onValueChange={(value) => apply({ origin: value as Filters["origin"] })} />
      {filters.recordId ? <Button type="button" variant="outline" onClick={() => apply({ recordId: undefined })}><X className="size-4" />Um registro só</Button> : null}
    </div>
  );
}
