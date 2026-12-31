import { changeEntityLabels, changeOriginLabels } from "@/lib/change-field-labels";
import type { ChangeHistoryFilters } from "@/lib/interfaces/change-history";

const pick = <Key extends string>(value: string | string[] | undefined, labels: Record<Key, string>) =>
  typeof value === "string" && Object.hasOwn(labels, value) ? value as Key : undefined;

export function readChangeHistoryFilters(params: Record<string, string | string[] | undefined>): ChangeHistoryFilters {
  const page = Number(params.page);
  return {
    entityType: pick(params.type, changeEntityLabels),
    origin: pick(params.origin, changeOriginLabels),
    recordId: typeof params.record === "string" && params.record ? params.record : undefined,
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

export function changeHistoryHref({ entityType, origin, recordId, page }: ChangeHistoryFilters) {
  const params = new URLSearchParams();
  if (entityType) params.set("type", entityType);
  if (origin) params.set("origin", origin);
  if (recordId) params.set("record", recordId);
  if (page > 1) params.set("page", String(page));
  return params.size ? `/settings/history?${params}` : "/settings/history";
}
