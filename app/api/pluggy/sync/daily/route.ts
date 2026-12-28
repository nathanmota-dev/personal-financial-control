import { apiGuard } from "@/lib/auth/server";
import { synchronizeDatabase } from "@/lib/db/replica";
import { getPluggyClient, isPluggyConfigured } from "@/lib/server/pluggy/config";
import { runDailyPluggySync } from "@/lib/server/pluggy/daily-sync";
import { pluggyResponse, rejectPluggyMethod } from "@/lib/server/pluggy/route";
import { deferPluggyTask, finishPluggyRun, getPluggySyncDatabase } from "@/lib/server/pluggy/source-database";
import { privateRoute } from "@/lib/server/route-response";

async function handlePOST(request: Request) {
  const denied = await apiGuard(request);
  if (denied) return denied;
  return pluggyResponse(async () => {
    const db = await getPluggySyncDatabase();
    const result = await finishPluggyRun(async () => {
      const daily = await runDailyPluggySync({ db, client: getPluggyClient, configured: isPluggyConfigured(), defer: deferPluggyTask });
      // The page refreshes on this response, so the replica must already have what the run wrote.
      if (daily.ran) await synchronizeDatabase();
      return daily;
    });
    return Response.json({ ok: true, ...result });
  });
}

export const POST = privateRoute(handlePOST);

export const HEAD = rejectPluggyMethod;

export const OPTIONS = rejectPluggyMethod;
