import { hkdfSync, randomBytes } from "node:crypto";

type KeyVariable = "DATA_ENCRYPTION_KEY" | "DATA_ENCRYPTION_KEY_PREVIOUS";

const KEY_LENGTH = 32;
const KEY_ID_BYTES = 6;
const BASE64_PATTERN = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

// One entry per variable, replaced as soon as its value changes.
const parsedKeys = new Map<KeyVariable, { encoded: string; key: Buffer }>();
// Weak: what was derived from a key goes away with the key when it leaves the environment.
const derivedKeys = new WeakMap<Buffer, Map<string, Buffer>>();
const keyIds = new WeakMap<Buffer, string>();
let ephemeralDemoKey: Buffer | undefined;

export function parseEncryptionKey(encodedKey: string, variable: KeyVariable = "DATA_ENCRYPTION_KEY") {
  const normalized = encodedKey.trim();
  const key = BASE64_PATTERN.test(normalized) ? Buffer.from(normalized, "base64") : undefined;
  if (key?.length !== KEY_LENGTH) throw new Error(`${variable} must be a base64-encoded 32-byte key.`);
  return key;
}

function readKey(variable: KeyVariable, encoded: string) {
  const cached = parsedKeys.get(variable);
  if (cached?.encoded === encoded) return cached.key;
  const key = parseEncryptionKey(encoded, variable);
  parsedKeys.set(variable, { encoded, key });
  return key;
}

/** The key that writes and signs. The same environment value always returns the same object. */
export function getEncryptionKey() {
  const encoded = process.env.DATA_ENCRYPTION_KEY;
  if (encoded) return readKey("DATA_ENCRYPTION_KEY", encoded);
  if (["true", "1", "yes", "on"].includes(process.env.DEMO_MODE?.trim().toLowerCase() ?? "")) {
    ephemeralDemoKey ??= randomBytes(KEY_LENGTH);
    return ephemeralDemoKey;
  }
  throw new Error("DATA_ENCRYPTION_KEY is required to access monetary data.");
}

/** Set only during a rotation, to read what the current key has not rewritten yet. It never writes or signs. */
export function getPreviousEncryptionKey() {
  const encoded = process.env.DATA_ENCRYPTION_KEY_PREVIOUS;
  if (!encoded?.trim()) return undefined;
  const key = readKey("DATA_ENCRYPTION_KEY_PREVIOUS", encoded);
  return key.equals(getEncryptionKey()) ? undefined : key;
}

export function derivedKey(purpose: string, key: Buffer) {
  let purposes = derivedKeys.get(key);
  if (!purposes) derivedKeys.set(key, purposes = new Map());
  let result = purposes.get(purpose);
  if (!result) purposes.set(purpose, result = Buffer.from(hkdfSync("sha256", key, "pfc:v2", purpose, KEY_LENGTH)));
  return result;
}

/** Public name of a key, stored in every payload. It is derived one way, so it does not reveal the key. */
export function encryptionKeyId(key: Buffer) {
  let id = keyIds.get(key);
  if (!id) keyIds.set(key, id = derivedKey("key-id", key).toString("base64url", 0, KEY_ID_BYTES));
  return id;
}
