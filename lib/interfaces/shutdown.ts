export type ShutdownState = { pendingWork: number };
export type ShutdownGlobal = typeof globalThis & { __pfcShutdown?: ShutdownState };
