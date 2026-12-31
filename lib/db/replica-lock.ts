import { createHash } from "node:crypto";
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, realpathSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { currentOwner, ownerHasEnded } from "./lock-owner";

/** The owner is written right after the file is created, so an unreadable lock older than this was cut short. */
const UNREADABLE_LOCK_MS = 10_000;

function isAbandoned(lock: string) {
  let content: string;
  let modifiedAt: number;
  try { content = readFileSync(lock, "utf8"); modifiedAt = statSync(lock).mtimeMs; }
  catch { return false; }
  let owner: unknown;
  try { owner = JSON.parse(content); }
  catch { return Date.now() - modifiedAt > UNREADABLE_LOCK_MS; }
  return typeof owner === "object" && owner !== null && ownerHasEnded(owner);
}

/** Returns nothing when another process already holds the lock. */
function createLock(lock: string) {
  let descriptor: number;
  try { descriptor = openSync(lock, "wx", 0o600); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "EEXIST") return; throw error; }
  try {
    writeFileSync(descriptor, JSON.stringify(currentOwner()));
    fsyncSync(descriptor);
  } catch (error) { unlinkSync(lock); throw error; }
  finally { closeSync(descriptor); }
  return () => { unlinkSync(lock); };
}

/** A crash leaves the lock in place. It is only replaced when its owner has provably ended. */
function acquireLock(lock: string): () => void {
  let release = createLock(lock);
  if (!release && isAbandoned(lock)) {
    // Every removal happens under a second lock and checks again, or a slower process could delete the new owner's lock.
    const releaseTakeover = acquireLock(`${lock}.takeover`);
    try {
      if (isAbandoned(lock)) {
        unlinkSync(lock);
        // A process that was just starting may still get here first.
        release = createLock(lock);
      }
    } finally { releaseTakeover(); }
  }
  if (release) return release;
  throw new Error("Replica is reserved by another process. Stop it before using this path; see docs/turso-replica.md for stale locks.");
}

export function reserveReplica(path: string, remote: string, encryptionKey: string) {
  const absolute = resolve(path);
  mkdirSync(dirname(absolute), { recursive: true, mode: 0o700 });
  const file = join(realpathSync(dirname(absolute)), basename(absolute));
  if (statSync(dirname(file)).mode & 0o077) throw new Error("Use a private replica directory (permissions 0700), such as .local/replica.");
  if (existsSync(file) && realpathSync(file) !== file) throw new Error("Replica files must not be symbolic links.");
  const release = acquireLock(`${file}.lock`);
  try {
    const identity = createHash("sha256").update(`${remote}\0${encryptionKey}`).digest("hex");
    const metadata = `${file}.identity`;
    if (existsSync(metadata)) {
      if (readFileSync(metadata, "utf8") !== identity) throw new Error("Replica belongs to another database or encryption key. Choose a new replica path.");
    } else {
      if (existsSync(file)) throw new Error("Refusing to reuse an existing database as a replica. Choose an unused path.");
      writeFileSync(metadata, identity, { flag: "wx", mode: 0o600 });
    }
    return { file, release };
  } catch (error) { release(); throw error; }
}
