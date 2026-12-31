import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { currentOwner, ownerHasEnded } from "@/lib/db/lock-owner";
import { reserveReplica } from "@/lib/db/replica-lock";

const remote = "libsql://example.invalid";
const linux = process.platform === "linux";
// Waits for a line on stdin before reserving, so that several processes can start together.
const holder = `
  import { reserveReplica } from "./lib/db/replica-lock.ts";
  process.stdout.write("up\\n");
  process.stdin.once("data", () => {
    try { reserveReplica(process.env.REPLICA, "${remote}", "key"); process.stdout.write("reserved\\n"); }
    catch (error) { process.stdout.write(error.message + "\\n"); }
  });
`;
let directory: string;
let path: string;
let lock: string;
let children: ChildProcess[];

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "pfc-lock-test-"));
  path = join(directory, "replica", "finance.db");
  lock = `${path}.lock`;
  children = [];
  mkdirSync(join(directory, "replica"), { mode: 0o700 });
});
afterEach(async () => {
  await Promise.all(children.map(kill));
  rmSync(directory, { recursive: true, force: true });
});

async function kill(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exit = once(child, "exit");
  child.kill("SIGKILL");
  await exit;
}
async function nextLine(child: ChildProcess) { return String((await once(child.stdout!, "data"))[0]).trim(); }
async function startHolder() {
  const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", holder],
    { env: { ...process.env, REPLICA: path }, stdio: ["pipe", "pipe", "inherit"] });
  children.push(child);
  expect(await nextLine(child)).toBe("up");
  return child;
}
function reserveIn(child: ChildProcess) { const line = nextLine(child); child.stdin!.write("go\n"); return line; }
function reserve() { return reserveReplica(path, remote, "key"); }
function writeLock(content: string, ageMs = 0, file = lock) {
  writeFileSync(file, content, { mode: 0o600 });
  const time = new Date(Date.now() - ageMs);
  utimesSync(file, time, time);
}
function expectTakenOver() {
  const reservation = reserve();
  expect(JSON.parse(readFileSync(lock, "utf8"))).toMatchObject({ pid: process.pid, machine: currentOwner().machine });
  reservation.release();
  expect(readdirSync(join(directory, "replica"))).toEqual(["finance.db.identity"]);
}

describe("replica lock after an abrupt end", () => {
  it("keeps the lock of a running process and replaces it after kill -9", async () => {
    const child = await startHolder();
    expect(await reserveIn(child)).toBe("reserved");
    expect(() => reserve()).toThrow("reserved");
    await kill(child);
    expect(existsSync(lock)).toBe(true);
    expectTakenOver();
  }, 30_000);
  it("lets a single process take over an abandoned lock", async () => {
    const dead = await startHolder();
    await reserveIn(dead);
    await kill(dead);
    const rivals = await Promise.all(Array.from({ length: 6 }, startHolder));
    const results = await Promise.all(rivals.map(reserveIn));
    expect(results.filter(result => result === "reserved")).toHaveLength(1);
    expect(results.filter(result => result !== "reserved")).toEqual(Array(5).fill(expect.stringContaining("Replica is reserved")));
    expect(JSON.parse(readFileSync(lock, "utf8")).pid).toBe(rivals[results.indexOf("reserved")].pid);
  }, 30_000);
  it.each(["", "\0\0\0\0", '{"pid":12'])("replaces the unreadable lock %j only when it is not recent", content => {
    writeLock(content);
    expect(() => reserve()).toThrow("reserved");
    writeLock(content, 60_000);
    expectTakenOver();
  });
  it.each(["null", "7", "{}", JSON.stringify({ pid: 2 ** 30, startedAt: "2026-01-01T00:00:00.000Z" })])("keeps the lock %s, which does not identify its owner", content => {
    writeLock(content, 60_000);
    expect(() => reserve()).toThrow("reserved");
    expect(readFileSync(lock, "utf8")).toBe(content);
  });
  it("recovers from a takeover that was also interrupted, and respects one in progress", () => {
    writeLock("", 60_000);
    writeLock(JSON.stringify(currentOwner()), 0, `${lock}.takeover`);
    expect(() => reserve()).toThrow("reserved");
    expect(readFileSync(lock, "utf8")).toBe("");
    writeLock("", 60_000, `${lock}.takeover`);
    expectTakenOver();
  });
  it("reports a failure that is not a reservation", () => {
    mkdirSync(join(directory, "file-parent"), { mode: 0o700 });
    expect(() => reserveReplica(join(directory, "file-parent", "x".repeat(252)), remote, "key")).toThrow("ENAMETOOLONG");
  });
});

describe("lock owner", () => {
  const missing = 2 ** 30;
  it("treats the current process as running", () => { expect(ownerHasEnded(currentOwner())).toBe(false); });
  it("detects a process that no longer exists", () => { expect(ownerHasEnded({ ...currentOwner(), pid: missing })).toBe(true); });
  it("never judges an owner from another machine", () => {
    expect(ownerHasEnded({ ...currentOwner(), pid: missing, machine: "other", boot: "other" })).toBe(false);
  });
  it.each([0, -1, 1.5, undefined])("keeps an owner with the invalid pid %s", pid => {
    expect(ownerHasEnded({ ...currentOwner(), pid })).toBe(false);
  });
  it.runIf(linux)("detects a reused pid and a restarted computer", () => {
    expect(ownerHasEnded({ ...currentOwner(), processStart: "1" })).toBe(true);
    expect(ownerHasEnded({ ...currentOwner(), processStart: null })).toBe(false);
    expect(ownerHasEnded({ ...currentOwner(), boot: "previous" })).toBe(true);
    expect(ownerHasEnded({ ...currentOwner(), pid: missing, boot: null })).toBe(false);
  });
  it.runIf(linux)("only trusts another pid namespace when the same container restarted", () => {
    const current = { ...currentOwner(), container: "0123456789ab" };
    const previous = { ...current, pid: missing, pidNamespace: "pid:[1]" };
    expect(ownerHasEnded(previous, current)).toBe(true);
    expect(ownerHasEnded({ ...previous, container: "ba9876543210" }, current)).toBe(false);
    expect(ownerHasEnded({ ...previous, container: null }, { ...current, container: null })).toBe(false);
  });
});
