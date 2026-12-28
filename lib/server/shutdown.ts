import type { ShutdownGlobal, ShutdownState } from "@/lib/interfaces/shutdown";

/** Time every shutdown has to answer the open requests. */
const GRACE_MS = 8_000;
/** Longest wait for work that must finish, such as a bank sync. The launcher and Docker wait a little more before killing. */
const LIMIT_MS = 25_000;
const CHECK_INTERVAL_MS = 250;
const EXIT_CODES = { SIGINT: 130, SIGTERM: 143 } as const;

// Next.js loads separate module instances per route, but the shutdown is one per process.
function shutdownState(): ShutdownState {
  const shared = globalThis as ShutdownGlobal;
  shared.__pfcShutdown ??= { pendingWork: 0 };
  return shared.__pfcShutdown;
}

/**
 * Keeps the server alive until `work` ends, even when the client leaves before the response. `keepAlive` is Next's `after`,
 * whose promises are awaited before the process exits.
 */
export async function finishBeforeShutdown<T>(work: Promise<T>, keepAlive: (work: Promise<unknown>) => void): Promise<T> {
  const state = shutdownState();
  state.pendingWork += 1;
  const tracked = work.finally(() => { state.pendingWork -= 1; });
  keepAlive(tracked.catch(() => undefined));
  return tracked;
}

/** Next.js waits without a limit, so a hung connection would hold the shutdown forever. */
export function limitShutdown(exit: (code: number) => void = process.exit) {
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      const startedAt = Date.now();
      const timer = setInterval(() => {
        const elapsed = Date.now() - startedAt;
        if (elapsed < GRACE_MS || (elapsed < LIMIT_MS && shutdownState().pendingWork > 0)) return;
        clearInterval(timer);
        exit(EXIT_CODES[signal]);
      }, CHECK_INTERVAL_MS);
      timer.unref();
    });
  }
}
