import { connection } from "next/server";

import { NetWorthView } from "@/components/finance/net-worth/net-worth-view";
import { requirePageSession } from "@/lib/auth/server";
import type { NetWorthHistory } from "@/lib/interfaces/net-worth";
import { getNetWorthHistory } from "@/lib/server/net-worth";

export default async function NetWorthPage() {
  await requirePageSession();
  await connection();
  let history: NetWorthHistory | null = null;
  let loadError: string | undefined;
  try {
    history = await getNetWorthHistory();
  } catch {
    loadError = "Não foi possível carregar o patrimônio agora.";
  }
  return <NetWorthView history={history} loadError={loadError} />;
}
