import { getEncryptionKey, getPreviousEncryptionKey } from "@/lib/crypto/keys";
import type { ServerEnv } from "@/lib/env";
import type { KeyRotationSettings } from "@/lib/interfaces/key-rotation";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

function localFile(url: string) {
  if (!url.startsWith("file:")) return undefined;
  const file = url.startsWith("file://") ? fileURLToPath(url) : resolve(url.slice("file:".length));
  // Opening a missing file would create an empty database and report success on it.
  if (!existsSync(file)) throw new Error(`Database file not found: ${file}`);
  if (existsSync(`${file}.identity`)) throw new Error("This file is a Turso replica. Rotate the remote database: set its URL and token instead of the path of the replica.");
  return file;
}

/** The keys come only from the environment, so they never show up in the shell history or in the process list. */
export function keyRotationSettings(env: ServerEnv, apply: boolean): KeyRotationSettings {
  if (env.DEMO_MODE) throw new Error("The key rotation does not run in demo mode.");
  if (!process.env.DATABASE_URL && !process.env.TURSO_DATABASE_URL) {
    throw new Error("Explicit DATABASE_URL or TURSO_DATABASE_URL is required; the key rotation never falls back to another database.");
  }
  const current = getEncryptionKey();
  const previous = getPreviousEncryptionKey();
  if (env.DATA_ENCRYPTION_KEY_PREVIOUS && !previous) throw new Error("DATA_ENCRYPTION_KEY and DATA_ENCRYPTION_KEY_PREVIOUS are the same key. Put the new one in DATA_ENCRYPTION_KEY.");
  if (apply && !previous) throw new Error("DATA_ENCRYPTION_KEY_PREVIOUS is required to rotate. Without it, only the check without --apply is available.");
  return { databaseUrl: env.DATABASE_URL, databaseFile: localFile(env.DATABASE_URL), token: env.TOKEN, keys: { current, previous }, replicaPath: env.TURSO_REPLICA_PATH };
}
