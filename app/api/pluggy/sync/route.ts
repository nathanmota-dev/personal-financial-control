import { apiGuard } from "@/lib/auth/server";
import { getFinanceDatabase } from "@/lib/db";
import { synchronizeDatabase } from "@/lib/db/replica";
import { getPluggyClient } from "@/lib/server/pluggy/config";
import { pluggySyncRequestSchema } from "@/lib/server/pluggy/inputs";
import { pluggyResponse, rejectPluggyMethod } from "@/lib/server/pluggy/route";
import { deferPluggyTask, finishPluggyRun, getPluggySyncDatabase } from "@/lib/server/pluggy/source-database";
import { runPluggySync } from "@/lib/server/pluggy/sync";
import { getLatestPluggyRun } from "@/lib/server/pluggy/sync-runs";
import { privateRoute } from "@/lib/server/route-response";

async function handleGET(request: Request) {
  const denied = await apiGuard(request);
  if (denied) return denied;
  return pluggyResponse(async () => Response.json({ ok: true, ...(await getLatestPluggyRun(await getFinanceDatabase())) }));
}

async function handlePOST(request: Request) {
  const denied = await apiGuard(request);
  if (denied) return denied;
  return pluggyResponse(async () => {
    const { dryRun } = pluggySyncRequestSchema.parse(await request.json());
    const db = await getPluggySyncDatabase();
    const run = await finishPluggyRun(async () => {
      const result = await runPluggySync({ db, client: getPluggyClient(), dryRun, defer: deferPluggyTask });
      // The page refreshes on this response, so the replica must already have what the run wrote.
      if (!dryRun) await synchronizeDatabase();
      return result;
    });
    return Response.json({ ok: true, run });
  });
}

export const GET = privateRoute(handleGET);

export const POST = privateRoute(handlePOST);

export const HEAD = rejectPluggyMethod;

export const OPTIONS = rejectPluggyMethod;
