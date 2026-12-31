import { AsyncLocalStorage } from "node:async_hooks";

import type { ChangeContext, ChangeOrigin } from "@/lib/interfaces/change-history";

// Next.js loads separate module instances for pages, actions and route handlers, which must share one context.
const runtime = globalThis as typeof globalThis & { __pfcChangeContext?: AsyncLocalStorage<ChangeContext> };
const storage = runtime.__pfcChangeContext ??= new AsyncLocalStorage<ChangeContext>();

export function currentChangeContext(): ChangeContext {
  return storage.getStore() ?? { origin: "system" };
}

/** Every write made by `operation` is recorded in the change history with this origin. The innermost call wins. */
export function runWithChangeOrigin<T>(origin: ChangeOrigin, operation: () => Promise<T>): Promise<T> {
  return storage.run({ origin }, operation);
}

/** Only for data that no person entered, such as the demo fixture. */
export function runWithoutChangeHistory<T>(operation: () => Promise<T>): Promise<T> {
  return storage.run({ origin: "system", isDisabled: true }, operation);
}

export function runAsUndo<T>(change: { id: string; entityId: string }, operation: () => Promise<T>): Promise<T> {
  const { origin } = currentChangeContext();
  return storage.run({ origin, undo: { changeId: change.id, entityId: change.entityId, isRecorded: false } }, operation);
}
