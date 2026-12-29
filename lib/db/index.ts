import { runWithoutChangeHistory } from "@/lib/db/change-origin";
import { protectContentPersistence } from "@/lib/db/content-persistence";
import { keepAliveFetch } from "@/lib/db/keep-alive-fetch";
import { migrateDatabase } from "@/lib/db/migrate";
import { createClient, type Client } from "@libsql/client";
import { getReplicaRuntime } from "@/lib/db/replica";
import { is } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";
import { getTableConfig,SQLiteTable } from "drizzle-orm/sqlite-core";
import { mkdtempSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import * as schema from "@/lib/db/schema";
import {
accounts,
categories,
creditCardCharges,
creditCardInstallments,
creditCardLimits,
financialGoalAllocations,
financialGoals,
investmentHoldings,
investmentPortfolio,
investmentPositionSnapshots,
investmentPurposeAllocations,
investmentPurposes,
monthlyBudgets,
recurringTemplates,
transactions,
transfers,
} from "@/lib/db/schema";
import { createDemoFixture } from "@/lib/demo/fixture";
import { getServerEnv } from "@/lib/env";
import type { FinanceDatabaseRuntime } from "@/lib/interfaces/database";
import { todayDate } from "@/lib/utils/finance-date";

export function createDatabase(url: string, authToken?: string) {
  const client = createClient({
    url,
    authToken,
    fetch: keepAliveFetch,
  });

  return wrapDatabase(client);
}

function wrapDatabase(client: Client) {
  for (const value of Object.values(schema)) if (is(value, SQLiteTable)) getTableConfig(value as SQLiteTable);
  return protectContentPersistence(drizzle({ client, schema }));
}

export type AppDb = ReturnType<typeof createDatabase>;

let cachedDatabase: AppDb | undefined;
let demoDatabase: { url: Promise<string>; database: Promise<AppDb> } | undefined;
// Next.js loads separate module instances for pages, actions and route handlers.
const databaseRuntime = globalThis as FinanceDatabaseRuntime;

export async function getDatabase() {
  if (cachedDatabase) {
    return cachedDatabase;
  }

  const env = getServerEnv();

  if (env.DEMO_MODE) {
    throw new Error("Demo mode uses its in-memory database. Call getFinanceDatabase instead.");
  }

  cachedDatabase = env.TURSO_REPLICA_PATH
    ? wrapDatabase((await getReplicaRuntime(env)).client)
    : createDatabase(env.DATABASE_URL, env.TOKEN);

  return cachedDatabase;
}

export async function getFinanceDatabase() {
  const env = getServerEnv();

  if (!env.DEMO_MODE) {
    return getDatabase();
  }

  const today = todayDate();
  const month = today.slice(0, 7);
  if (databaseRuntime.__pfcDemoDatabase?.month !== month) {
    databaseRuntime.__pfcDemoDatabase = { month, url: initializeDemoDatabase(today) };
  }
  const { url } = databaseRuntime.__pfcDemoDatabase;
  // Share the storage, keeping each bundle's Drizzle objects in its own runtime.
  if (demoDatabase?.url !== url) {
    demoDatabase = { url, database: url.then(createDatabase) };
  }
  return demoDatabase.database;
}

async function initializeDemoDatabase(today: string) {
  const demoDirectory = mkdtempSync(join(tmpdir(), "pfc-demo-"));
  const url = `file:${join(demoDirectory, "demo.db")}`;
  const database = createDatabase(url);

  try {
    await migrateDatabase(database.$client);
    const demoFixture = createDemoFixture(today);

    await runWithoutChangeHistory(() => database.transaction(async (transaction) => {
      await transaction
        .insert(categories)
        .values(demoFixture.categories)
        .onConflictDoNothing();
      await transaction.insert(accounts).values(demoFixture.accounts);
      await transaction.insert(recurringTemplates).values(demoFixture.recurringTemplates);
      await transaction.insert(transactions).values(demoFixture.transactions);
      await transaction.insert(transfers).values(demoFixture.transfers);
      await transaction.insert(creditCardCharges).values(demoFixture.creditCardCharges);
      await transaction
        .insert(creditCardInstallments)
        .values(demoFixture.creditCardInstallments);
      await transaction.insert(creditCardLimits).values(demoFixture.creditCardLimits);
      await transaction.insert(investmentPortfolio).values(demoFixture.investmentPortfolio);
      await transaction.insert(investmentHoldings).values(demoFixture.investmentHoldings);
      await transaction.insert(investmentPositionSnapshots).values(demoFixture.investmentPositionSnapshots);
      await transaction.insert(investmentPurposes).values(demoFixture.investmentPurposes);
      await transaction
        .insert(investmentPurposeAllocations)
        .values(demoFixture.investmentPurposeAllocations);
      await transaction.insert(financialGoals).values(demoFixture.financialGoals);
      await transaction
        .insert(financialGoalAllocations)
        .values(demoFixture.financialGoalAllocations);
      await transaction.insert(monthlyBudgets).values(demoFixture.monthlyBudgets);
    }));

    process.once("exit", () => {
      rmSync(demoDirectory, { recursive: true, force: true });
    });

    return url;
  } catch (error) {
    rmSync(demoDirectory, { recursive: true, force: true });
    throw error;
  } finally {
    database.$client.close();
  }
}
