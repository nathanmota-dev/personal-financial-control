import { getEncryptionKey } from "@/lib/crypto/keys";
import {
createCipheriv,
createDecipheriv,
randomBytes,
} from "node:crypto";

export { parseEncryptionKey } from "@/lib/crypto/keys";

const ALGORITHM = "aes-256-gcm";
const VERSION = "pfc:v1";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const INTEGER_PATTERN = /^-?(?:0|[1-9]\d*)$/;

function encode(value: Buffer) {
  return value.toString("base64url");
}

function decode(value: string) {
  const decoded = Buffer.from(value, "base64url");

  if (decoded.toString("base64url") !== value) {
    throw new Error("Encrypted monetary value is malformed.");
  }

  return decoded;
}

function assertMoneyValue(value: number) {
  if (!Number.isSafeInteger(value)) {
    throw new Error("Monetary values must be safe integers in cents.");
  }
}

export function encryptMoney(value: number, context: string, key = getEncryptionKey()) {
  assertMoneyValue(value);

  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  cipher.setAAD(Buffer.from(context, "utf8"));

  const ciphertext = Buffer.concat([
    cipher.update(String(value), "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${VERSION}:${encode(iv)}:${encode(ciphertext)}:${encode(authTag)}`;
}

export function decryptMoney(
  payload: string,
  context: string,
  key = getEncryptionKey()
) {
  if (typeof payload !== "string") {
    throw new Error("Encrypted monetary value is malformed.");
  }

  const parts = payload.split(":");

  if (parts.length !== 5 || `${parts[0]}:${parts[1]}` !== VERSION) {
    throw new Error("Encrypted monetary value is malformed.");
  }

  const iv = decode(parts[2]);
  const ciphertext = decode(parts[3]);
  const authTag = decode(parts[4]);

  if (
    iv.length !== IV_LENGTH ||
    authTag.length !== AUTH_TAG_LENGTH ||
    ciphertext.length === 0
  ) {
    throw new Error("Encrypted monetary value is malformed.");
  }

  try {
    const decipher = createDecipheriv(ALGORITHM, key, iv);
    decipher.setAAD(Buffer.from(context, "utf8"));
    decipher.setAuthTag(authTag);

    const plaintext = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8");

    if (!INTEGER_PATTERN.test(plaintext)) {
      throw new Error("Encrypted monetary value is invalid.");
    }

    const value = Number(plaintext);
    assertMoneyValue(value);

    if (String(value) !== plaintext) {
      throw new Error("Encrypted monetary value is invalid.");
    }

    return value;
  } catch (error) {
    if (error instanceof Error && error.message === "Encrypted monetary value is invalid.") {
      throw error;
    }

    throw new Error("Encrypted monetary value could not be authenticated.");
  }
}

export function isEncryptedMoneyPayload(value: unknown): value is string {
  return typeof value === "string" && value.startsWith(`${VERSION}:`);
}

export const moneyEncryptionVersion = VERSION;
