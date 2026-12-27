"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { PluggyPartialSyncDetails } from "@/components/finance/open-finance/pluggy-partial-sync-details";
import { useDatabaseSync } from "@/lib/database-sync-context";
import type { PluggyDailySyncResult } from "@/lib/interfaces/pluggy";
import type { PluggyDailySyncProps } from "@/lib/interfaces/components/open-finance";
import { pluggyOutdatedBanks } from "@/lib/pluggy-ui";

const PARTIAL_TOAST_ID = "pluggy-partial-sync";
/** Longer than the default, so there is time to read the bank names. */
const PARTIAL_TOAST_DURATION_MS = 10_000;

async function requestDailySync(): Promise<PluggyDailySyncResult | null> {
  // A background check must not redirect: session locking is handled by SessionActivity.
  const response = await fetch("/api/pluggy/sync/daily", { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: "{}" });
  return response.ok ? await response.json() as PluggyDailySyncResult : null;
}

/** Asks the server once per app load; the server decides whether today's sync already happened. */
export function PluggyDailySync({ demoMode }: PluggyDailySyncProps) {
  const { canWrite } = useDatabaseSync();
  const router = useRouter();
  const requested = useRef(false);
  const mounted = useRef(false);

  // The toaster outlives this component, so the lock and login pages must not keep showing bank names.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      toast.dismiss(PARTIAL_TOAST_ID);
    };
  }, []);

  useEffect(() => {
    if (demoMode || !canWrite || requested.current) return;
    requested.current = true;
    requestDailySync()
      .then((result) => {
        if (!result?.ran) return;
        if (result.run.status === "failed") {
          toast.error("A sincronização automática com os bancos falhou. Veja os detalhes em Configurações.");
          return;
        }
        if (result.run.status !== "partial") toast.success("Bancos sincronizados.");
        else if (mounted.current) {
          toast.warning("A sincronização automática com os bancos ficou incompleta.", {
            id: PARTIAL_TOAST_ID,
            duration: PARTIAL_TOAST_DURATION_MS,
            description: <PluggyPartialSyncDetails banks={pluggyOutdatedBanks(result.run.summary)} />,
          });
        }
        router.refresh();
      })
      // The manual sync in Configurações stays available, so a background failure stays quiet.
      .catch(() => undefined);
  }, [demoMode, canWrite, router]);

  return null;
}
