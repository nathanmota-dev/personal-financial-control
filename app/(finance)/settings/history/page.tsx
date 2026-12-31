import { ChangeHistoryView } from "@/components/finance/change-history/change-history-view";
import { requirePageSession } from "@/lib/auth/server";
import { readChangeHistoryFilters } from "@/lib/change-history-filters";
import type { ChangeHistoryPage as ChangeHistoryPageData } from "@/lib/interfaces/change-history";
import { listChangeHistory } from "@/lib/server/change-history/list";

export default async function ChangeHistoryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePageSession();
  const filters = readChangeHistoryFilters(await searchParams);
  let history: ChangeHistoryPageData | undefined;
  try {
    history = await listChangeHistory(filters);
  } catch {}
  return <ChangeHistoryView history={history ?? { changes: [], total: 0, page: 1, pageCount: 1 }} filters={filters} loadError={!history} />;
}
