import { createHmac, timingSafeEqual } from "node:crypto";
import { performance } from "node:perf_hooks";
import { z } from "zod";
import { derivedKey, getEncryptionKey } from "@/lib/crypto/keys";
import { SESSION_SECONDS } from "./config";
import { maxLockTimeoutMinutes } from "./lock-timeout";
import type { LocalSession, LockSettings, UnlockSession } from "@/lib/interfaces/local-auth";

// Stable across Next bundles in the same server process, new after a restart.
export const bootId = `${process.pid}:${performance.timeOrigin}`;
/** Cookies are signed and checked with the current key only: whoever has a replaced key must not be able to forge a session. */
function signature(value: string, purpose: "session" | "unlock") {
  return createHmac("sha256", derivedKey(purpose, getEncryptionKey())).update(value);
}
export function signCookie(payload: LocalSession | UnlockSession, purpose: "session" | "unlock") {
  const value = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${value}.${signature(value, purpose).digest("base64url")}`;
}
function readCookie(value: string | undefined, purpose: "session" | "unlock"): unknown {
  if (!value || value.length > 8000) return null;
  const [payload, encoded, extra] = value.split(".");
  if (!payload || !encoded || extra !== undefined || !/^[\w-]+$/.test(encoded)) return null;
  const expected = signature(payload, purpose).digest();
  const supplied = Buffer.from(encoded, "base64url");
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;
  try { return JSON.parse(Buffer.from(payload, "base64url").toString()); } catch { return null; }
}
const sessionSchema = z.object({
  v: z.literal(1), email: z.string().email(), uid: z.string().min(1),
  name: z.string().optional(), picture: z.string().optional(),
  iat: z.number().int(), exp: z.number().int(), ver: z.number().int().nonnegative(),
});
const unlockSchema = z.object({
  email: z.string().email(), ver: z.number().int().nonnegative(), lastActivity: z.number().int(),
  timeout: z.number().int().min(0).max(maxLockTimeoutMinutes), bootId: z.string().optional(),
});
export function readSession(value?: string, now = Date.now()): LocalSession | null {
  const result = sessionSchema.safeParse(readCookie(value, "session"));
  if (!result.success || result.data.exp <= now / 1000 || result.data.iat > now / 1000 + 30) return null;
  return result.data;
}
export function createSession(identity: Pick<LocalSession, "email" | "uid" | "name" | "picture">, ver: number): LocalSession {
  const iat = Math.floor(Date.now() / 1000);
  return { ...identity, v: 1, ver, iat, exp: iat + SESSION_SECONDS };
}
export function createUnlock(session: LocalSession, settings: LockSettings): UnlockSession {
  return { email: session.email, ver: session.ver, lastActivity: Date.now(), timeout: settings.lockTimeoutMinutes,
    ...(settings.lockOnClose ? { bootId } : {}) };
}
export function readUnlock(value: string | undefined, session: LocalSession, settings?: LockSettings, now = Date.now()): UnlockSession | null {
  const parsed = unlockSchema.safeParse(readCookie(value, "unlock"));
  if (!parsed.success) return null;
  const unlock = parsed.data;
  const timeout = settings?.lockTimeoutMinutes ?? unlock.timeout;
  if ((settings && (unlock.timeout !== settings.lockTimeoutMinutes || (unlock.bootId !== undefined) !== settings.lockOnClose)) ||
      unlock.email !== session.email || unlock.ver !== session.ver || unlock.lastActivity > now ||
      (timeout > 0 && now - unlock.lastActivity >= timeout * 60000) ||
      (unlock.bootId !== undefined && unlock.bootId !== bootId) ||
      (settings?.lockOnClose && unlock.bootId !== bootId)) return null;
  return unlock;
}
