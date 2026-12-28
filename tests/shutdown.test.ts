import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { finishBeforeShutdown, limitShutdown } from "@/lib/server/shutdown";
import { register } from "@/instrumentation";

const signals = ["SIGINT", "SIGTERM"] as const;
let before: Record<string, NodeJS.SignalsListener[]>;

beforeEach(() => {
  vi.useFakeTimers();
  before = Object.fromEntries(signals.map((signal) => [signal, process.listeners(signal) as NodeJS.SignalsListener[]]));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  for (const signal of signals) for (const listener of added(signal)) process.removeListener(signal, listener);
});
const added = (signal: (typeof signals)[number]) => (process.rawListeners(signal) as NodeJS.SignalsListener[]).filter((listener) => !before[signal].includes(listener));
/** Calls only the listeners under test, so the test runner does not stop. */
const send = (signal: (typeof signals)[number]) => added(signal).forEach((listener) => listener(signal));

describe("bounded shutdown", () => {
  it.each([["SIGTERM", 143], ["SIGINT", 130]] as const)("ends %s after a short grace when nothing must finish", (signal, code) => {
    const exit = vi.fn();
    limitShutdown(exit);
    vi.advanceTimersByTime(60_000);
    expect(exit).not.toHaveBeenCalled();
    send(signal);
    vi.advanceTimersByTime(7_000);
    expect(exit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_500);
    expect(exit).toHaveBeenCalledExactlyOnceWith(code);
  });

  it("waits longer for a running sync, and stops waiting when it ends", async () => {
    const exit = vi.fn();
    limitShutdown(exit);
    let finish!: (value: string) => void;
    const keepAlive = vi.fn();
    const work = finishBeforeShutdown(new Promise<string>((resolve) => { finish = resolve; }), keepAlive);
    expect(keepAlive).toHaveBeenCalledOnce();
    send("SIGTERM");
    vi.advanceTimersByTime(15_000);
    expect(exit).not.toHaveBeenCalled();
    finish("done");
    await expect(work).resolves.toBe("done");
    await keepAlive.mock.calls[0][0];
    vi.advanceTimersByTime(500);
    expect(exit).toHaveBeenCalledOnce();
  });

  it("gives up on work that never ends", () => {
    const exit = vi.fn();
    limitShutdown(exit);
    let fail!: (error: Error) => void;
    const work = finishBeforeShutdown(new Promise((_resolve, reject) => { fail = reject; }), () => undefined);
    send("SIGTERM");
    vi.advanceTimersByTime(24_000);
    expect(exit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_500);
    expect(exit).toHaveBeenCalledOnce();
    fail(new Error("late"));
    return expect(work).rejects.toThrow("late");
  });

  it("is installed only in the production Node.js server", async () => {
    vi.stubEnv("NEXT_RUNTIME", "edge");
    await register();
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    await register();
    expect(added("SIGTERM")).toHaveLength(0);
    vi.stubEnv("NODE_ENV", "production");
    await register();
    expect(added("SIGTERM")).toHaveLength(1);
  });
});
