import { CATEGORY_GROUP_DISPLAY } from "@/lib/category-markers";
import { categoryGroupLabels } from "@/lib/finance-ui";
import type { CategoryPreviewProps } from "@/lib/interfaces/category-catalog";
import { cn } from "@/lib/utils";

import { CategoryMarkerIcon } from "./marker-icon";

/** How the category will look in the Settings list while it is being typed. */
export function CategoryPreview({ name, group, marker }: CategoryPreviewProps) {
  const dotClassName = CATEGORY_GROUP_DISPLAY.find((entry) => entry.group === group)?.dotClassName;
  return (
    <div className="rounded-[14px] border border-border bg-surface p-3.5">
      <div className="flex items-center gap-3">
        <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-border bg-card">
          <CategoryMarkerIcon marker={marker} className="w-auto text-[22px]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold tracking-wider text-content uppercase">Prévia</p>
          <p className={cn("truncate text-[15px] font-semibold", name ? "text-content-strong" : "text-content-subtle")}>
            {name ? <span data-user-content>{name}</span> : "Nome da categoria"}
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-content">
          <span aria-hidden="true" className={cn("size-2 rounded-full", dotClassName)} />
          {categoryGroupLabels[group]}
        </span>
      </div>
      <p className="mt-2.5 text-xs text-content-muted">
        {marker?.kind === "emoji"
          ? "Nome da lista sugerida: a categoria ganha este emoji em todo o app."
          : marker
            ? "Fora da lista sugerida: a categoria mantém a cor própria dela."
            : "Fora da lista sugerida: a categoria ganha uma cor própria ao ser salva."}
      </p>
    </div>
  );
}
