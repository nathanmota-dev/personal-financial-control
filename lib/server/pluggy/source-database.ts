import "server-only";

import { after } from "next/server";

import { createDatabase, getFinanceDatabase, type AppDb } from "@/lib/db";
import { getDatabaseSyncStatus, synchronizeDatabase } from "@/lib/db/replica";
import { databaseUnavailable } from "@/lib/db/replica-errors";
import { getServerEnv } from "@/lib/env";
import type { PluggyDeferTask } from "@/lib/interfaces/pluggy";

let sourceDatabase: AppDb | undefined;

/**
 * The replica client pulls the changes after each write, and a pull blocks the main thread until Turso responds.
 * Over a long run that would leave the pages without a response, so a run uses the remote connection and pulls once.
 */
export async function getPluggySyncDatabase(): Promise<AppDb> {
  const env = getServerEnv();
  if (env.DEMO_MODE || !env.TURSO_REPLICA_PATH) return getFinanceDatabase();
  if ((await getDatabaseSyncStatus()).state === "unavailable") throw databaseUnavailable();
  sourceDatabase ??= createDatabase(env.DATABASE_URL, env.TOKEN);
  return sourceDatabase;
}

/** Suggestions are written after the response, so the replica is updated again once they finish. */
export const deferPluggyTask: PluggyDeferTask = (task) => after(async () => {
  await task();
  await synchronizeDatabase();
});
