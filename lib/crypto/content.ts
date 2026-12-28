import { derivedKey,encryptionKeyId,getEncryptionKey,getPreviousEncryptionKey } from "@/lib/crypto/keys";
import type { ContentType,ContentValue } from "@/lib/interfaces/encryption";
import { createCipheriv,createDecipheriv,createHmac,randomBytes } from "node:crypto";

export type { ContentType,ContentValue };

function validate(value: unknown, type: ContentType): asserts value is ContentValue {
  const valid = type === "text" ? typeof value === "string"
    : type === "boolean" ? typeof value === "boolean"
    : type === "timestamp" ? value instanceof Date && Number.isSafeInteger(value.getTime())
    : typeof value === "number" && Number.isSafeInteger(value);
  if (!valid) throw new Error(`Invalid encrypted ${type} value.`);
}
function canonical(value: ContentValue, type: ContentType) {
  validate(value, type);
  return JSON.stringify(type === "timestamp" ? (value as Date).getTime() : value);
}
function decode(value: string) {
  const bytes = Buffer.from(value, "base64url");
  if (bytes.toString("base64url") !== value) throw new Error("Malformed encrypted content.");
  return bytes;
}
// Payloads written before key rotation existed have no key id, neither in the text nor here.
function associatedData(context: string, type: ContentType, keyId?: string) {
  return Buffer.from(JSON.stringify(["pfc:v2", context, type, ...(keyId ? [keyId] : [])]));
}
/** `pfc:v2:<key id>:<nonce>:<ciphertext>:<tag>`. The prefix is the one that the CHECK constraints of the database require. */
export function encryptContent(value: ContentValue, context: string, type: ContentType, key = getEncryptionKey()) {
  const plaintext = canonical(value, type);
  const nonce = randomBytes(12);
  const keyId = encryptionKeyId(key);
  const cipher = createCipheriv("aes-256-gcm", derivedKey("content", key), nonce);
  cipher.setAAD(associatedData(context, type, keyId));
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return ["pfc", "v2", keyId, nonce.toString("base64url"), ciphertext.toString("base64url"), cipher.getAuthTag().toString("base64url")].join(":");
}
function parsePayload(payload: string) {
  const parts = typeof payload === "string" ? payload.split(":") : [];
  if (parts[0] !== "pfc" || parts[1] !== "v2" || (parts.length !== 5 && parts.length !== 6)) throw new Error("Malformed encrypted content.");
  const keyId = parts.length === 6 ? parts[2] : undefined;
  const [nonce, ciphertext, tag] = parts.slice(-3).map(decode);
  if (keyId === "" || nonce.length !== 12 || tag.length !== 16 || !ciphertext.length) throw new Error("Malformed encrypted content.");
  return { keyId, nonce, ciphertext, tag };
}
/** The key that wrote a payload, or undefined when it was written before payloads carried one. */
export function contentKeyId(payload: string) {
  return parsePayload(payload).keyId;
}
function* availableKeys(keys?: Buffer | readonly Buffer[]) {
  if (keys) { yield* Buffer.isBuffer(keys) ? [keys] : keys; return; }
  yield getEncryptionKey();
  const previous = getPreviousEncryptionKey();
  if (previous) yield previous;
}
function open({ keyId, nonce, ciphertext, tag }: ReturnType<typeof parsePayload>, context: string, type: ContentType, key: Buffer) {
  const decipher = createDecipheriv("aes-256-gcm", derivedKey("content", key), nonce);
  decipher.setAAD(associatedData(context, type, keyId));
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  const parsed = JSON.parse(plaintext);
  const value = type === "timestamp" ? new Date(parsed) : parsed;
  validate(value, type);
  if (canonical(value, type) !== plaintext) throw new Error("Invalid encrypted content.");
  return value;
}
/** Reads with `keys`, or with the configured ones: the current key and, during a rotation, the previous one. */
export function decryptContent(payload: string, context: string, type: ContentType, keys?: Buffer | readonly Buffer[]): ContentValue {
  const content = parsePayload(payload);
  let known = false;
  for (const candidate of availableKeys(keys)) {
    if (content.keyId && content.keyId !== encryptionKeyId(candidate)) continue;
    known = true;
    try { return open(content, context, type, candidate); } catch { /* A payload without a key id may belong to the next key. */ }
  }
  throw new Error(known
    ? `Encrypted content could not be authenticated: ${context} (${type}).`
    : `Encrypted content uses a key that is not configured: ${context} (${type}).`);
}
export function contentIndex(values: unknown[], context: string, key = getEncryptionKey()) {
  return createHmac("sha256", derivedKey("indexes", key)).update(JSON.stringify(["pfc:v2", context, values])).digest("hex");
}
/** Every index that a value may have in the database: during a rotation, some rows still have the one of the previous key. */
export function storedContentIndexes(values: unknown[], context: string) {
  return [...availableKeys()].map((key) => contentIndex(values, context, key));
}
