import { createHmac, hkdfSync } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSession, createUnlock, readSession, readUnlock, signCookie } from "@/lib/auth/local-session";
import { contentIndex, contentKeyId, decryptContent, encryptContent, storedContentIndexes } from "@/lib/crypto/content";
import { derivedKey, encryptionKeyId, getEncryptionKey, getPreviousEncryptionKey } from "@/lib/crypto/keys";
import { parseKeyRotationArgs, runKeyRotation } from "@/lib/db/key-rotation/cli";
import { keyRotationSettings } from "@/lib/db/key-rotation/settings";
import { getServerEnv } from "@/lib/env";
import { legacyPayload } from "@/tests/helpers/filled-database";

const oldKey = Buffer.alloc(32, 31);
const newKey = Buffer.alloc(32, 32);
const column = { context: "accounts.name", type: "text" } as const;

function configure(current: Buffer | string, previous: Buffer | string = "") {
  const encode = (key: Buffer | string) => typeof key === "string" ? key : key.toString("base64");
  vi.stubEnv("DATA_ENCRYPTION_KEY", encode(current));
  vi.stubEnv("DATA_ENCRYPTION_KEY_PREVIOUS", encode(previous));
}
beforeEach(() => configure(oldKey));
afterEach(() => vi.unstubAllEnvs());

describe("key cache", () => {
  it("derives once per key and follows every change of the environment", () => {
    const first = getEncryptionKey();
    expect(getEncryptionKey()).toBe(first);
    expect(derivedKey("content", first)).toBe(derivedKey("content", first));
    expect(derivedKey("content", first)).toEqual(Buffer.from(hkdfSync("sha256", oldKey, "pfc:v2", "content", 32)));
    const [payload, index] = [encryptContent("Conta", "accounts.name", "text"), contentIndex(["Conta"], "accounts.name")];
    configure(newKey);
    expect(getEncryptionKey()).toEqual(newKey);
    expect(contentIndex(["Conta"], "accounts.name")).not.toBe(index);
    expect(() => decryptContent(payload, "accounts.name", "text")).toThrow("uses a key that is not configured: accounts.name");
    configure(oldKey);
    expect(decryptContent(payload, "accounts.name", "text")).toBe("Conta");
  });
  it("names the invalid variable without repeating its value", () => {
    configure("not a key");
    expect(() => getEncryptionKey()).toThrow(/^DATA_ENCRYPTION_KEY must be a base64-encoded 32-byte key\.$/);
    configure(newKey, "short");
    expect(() => getPreviousEncryptionKey()).toThrow(/^DATA_ENCRYPTION_KEY_PREVIOUS must be a base64-encoded 32-byte key\.$/);
  });
  it("ignores a previous key that is empty or the same as the current one", () => {
    configure(newKey, "  ");
    expect(getPreviousEncryptionKey()).toBeUndefined();
    configure(newKey, newKey);
    expect(getPreviousEncryptionKey()).toBeUndefined();
    expect(storedContentIndexes(["x"], "accounts.name")).toHaveLength(1);
  });
});

describe("payloads that identify their key", () => {
  it("reads old and new formats with the key that wrote each one", () => {
    const identified = encryptContent("Conta", "accounts.name", "text", oldKey);
    const legacy = legacyPayload("Conta", column, oldKey);
    expect(contentKeyId(identified)).toBe(encryptionKeyId(oldKey));
    expect(contentKeyId(legacy)).toBeUndefined();
    for (const [current, previous] of [[oldKey, undefined], [newKey, oldKey]] as const) {
      configure(current, previous);
      for (const payload of [identified, legacy]) expect(decryptContent(payload, "accounts.name", "text")).toBe("Conta");
    }
    expect(contentKeyId(encryptContent("Conta", "accounts.name", "text"))).toBe(encryptionKeyId(newKey));
    configure(newKey);
    for (const payload of [identified, legacy]) expect(() => decryptContent(payload, "accounts.name", "text")).toThrow();
  });
  it("authenticates the identifier, so it can be neither removed nor replaced", () => {
    const parts = encryptContent("Conta", "accounts.name", "text").split(":");
    const removed = [...parts.slice(0, 2), ...parts.slice(3)].join(":");
    const replaced = [...parts.slice(0, 2), encryptionKeyId(newKey), ...parts.slice(3)].join(":");
    const empty = [...parts.slice(0, 2), "", ...parts.slice(3)].join(":");
    configure(oldKey, newKey);
    for (const payload of [removed, replaced, empty]) expect(() => decryptContent(payload, "accounts.name", "text")).toThrow();
  });
});

describe("sessions and the key", () => {
  const session = createSession({ email: "owner@example.com", uid: "owner" }, 0);
  const settings = { lockTimeoutMinutes: 15, lockOnClose: false };
  it("keeps the signature of the sessions that already exist", () => {
    const value = Buffer.from(JSON.stringify(session)).toString("base64url");
    const key = Buffer.from(hkdfSync("sha256", oldKey, "pfc:v2", "session", 32));
    expect(signCookie(session, "session")).toBe(`${value}.${createHmac("sha256", key).update(value).digest("base64url")}`);
  });
  it("signs everyone out when the key changes, even while the previous key still reads the data", () => {
    const cookies = { session: signCookie(session, "session"), unlock: signCookie(createUnlock(session, settings), "unlock") };
    expect(readSession(cookies.session)).toEqual(session);
    expect(readUnlock(cookies.unlock, session, settings)).not.toBeNull();
    configure(newKey, oldKey);
    expect(readSession(cookies.session)).toBeNull();
    expect(readUnlock(cookies.unlock, session, settings)).toBeNull();
    expect(readSession(signCookie(session, "session"))).toEqual(session);
  });
});

describe("rotation command configuration", () => {
  let directory: string;
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "pfc-rotation-"));
    await writeFile(join(directory, "finance.db"), "");
    vi.stubEnv("DATABASE_URL", `file:${join(directory, "finance.db")}`);
    configure(newKey, oldKey);
  });
  afterEach(() => rm(directory, { recursive: true, force: true }));
  const settings = (apply = true) => keyRotationSettings(getServerEnv(), apply);

  it("reads both keys and the target from the environment", () => {
    const file = join(directory, "finance.db");
    expect(settings()).toMatchObject({ databaseUrl: `file:${file}`, databaseFile: file, keys: { current: newKey, previous: oldKey } });
    vi.stubEnv("DATABASE_URL", `file://${file}`);
    expect(settings().databaseFile).toBe(file);
  });
  it("refuses unsafe configurations", async () => {
    configure(newKey, newKey);
    expect(() => settings(false)).toThrow("are the same key");
    configure(newKey);
    expect(() => settings()).toThrow("DATA_ENCRYPTION_KEY_PREVIOUS is required to rotate");
    expect(settings(false).keys.previous).toBeUndefined();
    configure(newKey, oldKey);
    await writeFile(join(directory, "finance.db.identity"), "");
    expect(() => settings()).toThrow("This file is a Turso replica");
    vi.stubEnv("DATABASE_URL", `file:${join(directory, "missing.db")}`);
    expect(() => settings()).toThrow("Database file not found");
    vi.stubEnv("DEMO_MODE", "true");
    expect(() => settings()).toThrow("demo mode");
    vi.stubEnv("DEMO_MODE", "false");
    vi.stubEnv("DATABASE_URL", undefined);
    vi.stubEnv("TURSO_DATABASE_URL", undefined);
    expect(() => settings()).toThrow("Explicit DATABASE_URL");
  });
  it("accepts only known arguments", () => {
    expect(parseKeyRotationArgs([])).toEqual({ apply: false, confirmTarget: undefined });
    expect(parseKeyRotationArgs(["--apply", "--confirm-target=finance.db"])).toEqual({ apply: true, confirmTarget: "finance.db" });
    for (const argv of [["--apply", "--dry-run"], ["--force"], ["apply"], ["--confirm-target"]]) expect(() => parseKeyRotationArgs(argv)).toThrow("Usage:");
  });
  it("points a replica user to the remote database", async () => {
    const logs: string[] = [];
    const remote = { databaseUrl: "libsql://finance-org.turso.io", keys: { current: newKey, previous: oldKey }, replicaPath: ".local/replica/finance.db" };
    await expect(runKeyRotation({ apply: true, confirmTarget: "finance.db" }, { client: {} as never, settings: remote, log: (message) => void logs.push(message) }))
      .rejects.toThrow("--confirm-target=finance-org.turso.io");
    expect(logs.join("\n")).toContain("the rotation writes to the remote database");
  });
});
