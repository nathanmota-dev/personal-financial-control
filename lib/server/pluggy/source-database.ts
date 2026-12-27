import "server-only";

import { after } from "next/server";

import { createDatabase, getFinanceDatabase, type AppDb } from "@/lib/db";
import { getDatabaseSyncStatus, synchronizeDatabase } from "@/lib/db/replica";
import { databaseUnavailable } from "@/lib/db/replica-errors";
import { getServerEnv } from "@/lib/env";
import type { PluggyDeferTask } from "@/lib/interfaces/pluggy";

let sourceDatabase: AppDb | undefined;

/**
 * The replica client is synchronous: each write waits for Turso on the main thread, so a long run would leave
 * every page without a response. A run uses the remote connection instead, and the pages keep reading the replica.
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
