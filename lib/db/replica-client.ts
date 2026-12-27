import type { Client, InArgs, InStatement, ResultSet, Transaction, TransactionMode } from "@libsql/client";
import type { ReplicaClientHooks } from "@/lib/interfaces/database-replica";
import { databaseUnavailable, isConnectionFailure } from "./replica-errors";

function isRead(statement: InStatement) {
  const sql = typeof statement === "string" ? statement : statement.sql;
  return /^\s*select\b/i.test(sql);
}

function changed(results: ResultSet[]) {
  return results.some((result) => result.rowsAffected > 0);
}

/**
 * Reads use the local replica and writes use the remote connection. The replica could also write, but it sends each
 * statement in separate requests and blocks the whole server while it waits for every one of them.
 */
export function serializeReplicaClient(raw: Client, remote: Client, hooks: ReplicaClientHooks) {
  let tail = Promise.resolve();
  async function acquire() {
    let release!: () => void;
    const previous = tail;
    tail = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    return release;
  }
  async function exclusive<T>(operation: () => Promise<T>): Promise<T> {
    const release = await acquire();
    try { return await operation(); } finally { release(); }
  }
  async function write<T>(operation: () => Promise<T>, hasChanges: (result: T) => boolean) {
    await hooks.beforeWrite();
    return exclusive(async () => {
      hooks.assertWritable();
      const result = await translateFailure(operation, true, hooks.failed);
      if (hasChanges(result)) await hooks.afterWrite();
      return result;
    });
  }
  function execute(client: Client, statement: InStatement, args?: InArgs) {
    return typeof statement === "string" ? client.execute(statement, args) : client.execute(statement);
  }
  const client: Client = {
    get closed() { return raw.closed; },
    protocol: raw.protocol,
    // A read does not wait for a write in progress: it shows the last synchronized data.
    execute: (statement: InStatement, args?: InArgs) => isRead(statement)
      ? translateFailure(() => execute(raw, statement, args), false, hooks.failed)
      : write(() => execute(remote, statement, args), (result) => changed([result])),
    batch: (statements, mode) => write(() => remote.batch(statements, mode), changed),
    executeMultiple: (sql) => write(() => remote.executeMultiple(sql), () => true),
    // Schema changes belong on the remote connection, never on this file.
    migrate: async () => { throw new Error("Run migrations on the remote database before syncing the replica."); },
    sync: () => exclusive(() => raw.sync()),
    reconnect: () => exclusive(async () => { raw.reconnect(); }),
    close: () => { raw.close(); remote.close(); },
    transaction: async (mode?: TransactionMode) => {
      await hooks.beforeWrite();
      const release = await acquire();
      try {
        hooks.assertWritable();
        const transaction = await translateFailure(() => remote.transaction(mode ?? "write"), false, hooks.failed);
        return serializedTransaction(transaction, release, hooks);
      } catch (error) { release(); throw error; }
    },
  };
  return { client, exclusive };
}

async function translateFailure<T>(operation: () => Promise<T>, uncertain: boolean, failed: () => void) {
  try { return await operation(); }
  catch (error) {
    if (!isConnectionFailure(error)) throw error;
    failed();
    throw databaseUnavailable(uncertain);
  }
}

function serializedTransaction(raw: Transaction, release: () => void, { failed, afterWrite }: ReplicaClientHooks): Transaction {
  let finished = false;
  let wrote = false;
  async function end(commit: boolean) {
    if (finished) return;
    finished = true;
    try {
      try { await translateFailure(() => commit ? raw.commit() : raw.rollback(), commit, failed); } finally { raw.close(); }
      if (commit && wrote) await afterWrite();
    } finally { release(); }
  }
  return {
    get closed() { return finished || raw.closed; },
    execute: async (statement) => {
      const result = await translateFailure(() => raw.execute(statement), false, failed);
      wrote ||= changed([result]);
      return result;
    },
    batch: async (statements) => {
      const results = await translateFailure(() => raw.batch(statements), false, failed);
      wrote ||= changed(results);
      return results;
    },
    executeMultiple: (sql) => { wrote = true; return translateFailure(() => raw.executeMultiple(sql), false, failed); },
    commit: () => end(true),
    rollback: () => end(false),
    close: () => {
      if (finished) return;
      finished = true;
      try { raw.close(); } finally { release(); }
    },
  };
}
