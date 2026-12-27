import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createDatabase, getFinanceDatabase } from "@/lib/db";
import { getDatabaseSyncStatus, synchronizeDatabase } from "@/lib/db/replica";
import type { DatabaseSyncStatus } from "@/lib/interfaces/database-replica";
import { deferPluggyTask, getPluggySyncDatabase } from "@/lib/server/pluggy/source-database";

const { scheduled } = vi.hoisted(() => ({ scheduled: [] as (() => Promise<void>)[] }));
vi.mock("next/server", () => ({ after: (task: () => Promise<void>) => { scheduled.push(task); } }));
vi.mock("@/lib/db", () => ({ createDatabase: vi.fn(() => "source"), getFinanceDatabase: vi.fn(async () => "pages") }));
vi.mock("@/lib/db/replica", () => ({ getDatabaseSyncStatus: vi.fn(), synchronizeDatabase: vi.fn() }));

const status = (state: DatabaseSyncStatus["state"]): DatabaseSyncStatus => ({ mode: "replica", state, lastSuccessfulSyncAt: null, revision: 1, intervalSeconds: 30 });

beforeEach(() => {
  vi.stubEnv("DEMO_MODE", "false");
  vi.stubEnv("DATABASE_URL", "libsql://example.invalid");
  vi.stubEnv("TOKEN", "test");
  vi.stubEnv("DATA_ENCRYPTION_KEY", Buffer.alloc(32, 1).toString("base64"));
  vi.stubEnv("TURSO_REPLICA_PATH", ".local/replica/test.db");
  vi.mocked(getDatabaseSyncStatus).mockResolvedValue(status("ready"));
});
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); scheduled.length = 0; });

it("rejects a run while the replica is disconnected", async () => {
  vi.mocked(getDatabaseSyncStatus).mockResolvedValue(status("unavailable"));
  await expect(getPluggySyncDatabase()).rejects.toMatchObject({ code: "DATABASE_UNAVAILABLE" });
  expect(createDatabase).not.toHaveBeenCalled();
});

it("keeps the run off the replica that the pages read, with a single remote connection", async () => {
  expect(await getPluggySyncDatabase()).toBe("source");
  expect(await getPluggySyncDatabase()).toBe("source");
  expect(createDatabase).toHaveBeenCalledExactlyOnceWith("libsql://example.invalid", "test");
  expect(getFinanceDatabase).not.toHaveBeenCalled();
});

it("uses the only database when there is no replica", async () => {
  vi.stubEnv("TURSO_REPLICA_PATH", "");
  expect(await getPluggySyncDatabase()).toBe("pages");
  expect(createDatabase).not.toHaveBeenCalled();
});

it("updates the replica only after a deferred task finishes", async () => {
  const order: string[] = [];
  vi.mocked(synchronizeDatabase).mockImplementation(async () => { order.push("replica"); return status("ready"); });
  deferPluggyTask(async () => { order.push("task"); });
  expect(order).toEqual([]);
  await scheduled[0]();
  expect(order).toEqual(["task", "replica"]);
});
