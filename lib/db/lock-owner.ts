import { createHash } from "node:crypto";
import { existsSync, readFileSync, readlinkSync } from "node:fs";
import { hostname } from "node:os";
import type { LockOwner } from "@/lib/interfaces/replica-lock";

function optional(read: () => string) {
  try { return read().trim() || null; } catch { return null; }
}

function processStart(pid: number) {
  // The command name, in parentheses, may contain spaces. The start time is the 20th field after it.
  return optional(() => readFileSync(`/proc/${pid}/stat`, "utf8").split(")").at(-1)!.trim().split(" ")[19] ?? "");
}

export function currentOwner(): LockOwner {
  const host = hostname();
  const machineId = optional(() => readFileSync("/etc/machine-id", "utf8"));
  return {
    pid: process.pid,
    startedAt: new Date().toISOString(),
    machine: createHash("sha256").update(JSON.stringify([process.platform, host, machineId])).digest("hex"),
    container: existsSync("/.dockerenv") && /^[0-9a-f]{12}$/.test(host) ? host : null,
    boot: optional(() => readFileSync("/proc/sys/kernel/random/boot_id", "utf8")),
    pidNamespace: optional(() => readlinkSync("/proc/self/ns/pid")),
    processStart: processStart(process.pid),
  };
}

function processIsGone(pid: number) {
  try { process.kill(pid, 0); return false; }
  catch (error) { return (error as NodeJS.ErrnoException).code === "ESRCH"; }
}

/** True only with proof that the owner has ended. Anything that cannot be verified counts as running. */
export function ownerHasEnded(owner: Partial<LockOwner>, current = currentOwner()) {
  if (!Number.isInteger(owner.pid) || owner.pid! <= 0 || owner.machine !== current.machine) return false;
  if (process.platform === "linux") {
    if (!owner.boot || !current.boot || !owner.pidNamespace || !current.pidNamespace) return false;
    if (owner.boot !== current.boot) return true;
    // A container runs one namespace at a time, so a new one means that the same container restarted.
    if (owner.pidNamespace !== current.pidNamespace) return current.container !== null && owner.container === current.container;
  }
  if (processIsGone(owner.pid!)) return true;
  const start = processStart(owner.pid!);
  return Boolean(owner.processStart && start && owner.processStart !== start);
}
