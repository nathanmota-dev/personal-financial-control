import { encryptionKeyId } from "@/lib/crypto/keys";
import { databaseTargetName } from "@/lib/db/database-target";
import type { KeyRotationCommand, KeyRotationDeps, RotationReport } from "@/lib/interfaces/key-rotation";
import { parseArgs } from "node:util";
import { assertDatabaseMatchesApp } from "./database";
import { inspectDatabase } from "./inspect";
import { buildRotationPlan } from "./plan";
import { assertNoProblems, pendingValues, rotateDatabase } from "./rotate";

export function parseKeyRotationArgs(argv: string[]): KeyRotationCommand {
  try {
    const { values } = parseArgs({ args: argv, options: {
      apply: { type: "boolean", default: false }, "dry-run": { type: "boolean", default: false }, "confirm-target": { type: "string" },
    } });
    if (values.apply && values["dry-run"]) throw new Error("Conflicting modes.");
    return { apply: values.apply, confirmTarget: values["confirm-target"] };
  } catch {
    throw new Error("Usage: db:rotate-key [--dry-run | --apply --confirm-target=<name>]");
  }
}

function printReport(report: RotationReport, log: KeyRotationDeps["log"]) {
  for (const { table, rows, values, pending } of report.tables) log(`  ${table}: ${rows} rows, ${values} values, ${pending} to rewrite`);
}

/** Overwritten values stay in the free pages of the file, still readable with the replaced key, until it is compacted. */
async function compactFile({ client, settings, log }: KeyRotationDeps) {
  if (!settings.databaseFile) return;
  try { await client.execute("VACUUM"); } catch {
    log("The file could not be compacted and may still contain old values under the previous key. Close the app and run the command again.");
  }
}

export async function runKeyRotation({ apply, confirmTarget }: KeyRotationCommand, deps: KeyRotationDeps) {
  const { client, settings: { databaseUrl, databaseFile, keys, replicaPath }, log } = deps;
  const target = databaseTargetName(databaseUrl);
  log(`Database target: ${target}${databaseFile ? ` (${databaseFile})` : ""}`);
  log(`Current key: ${encryptionKeyId(keys.current)}. Previous key: ${keys.previous ? encryptionKeyId(keys.previous) : "not set"}.`);
  if (replicaPath) log("TURSO_REPLICA_PATH is ignored here: the rotation writes to the remote database. Each key needs a new replica path; delete the old file afterwards.");
  if (apply && confirmTarget !== target) throw new Error(`Refusing to write. Pass --confirm-target=${target} to confirm this database.`);
  const plan = buildRotationPlan();
  await assertDatabaseMatchesApp(client, plan);
  if (!apply) {
    log("Mode: dry run, nothing will be written");
    const report = await inspectDatabase(client, plan, keys);
    printReport(report, log);
    assertNoProblems(report.problems, "Nothing was written.");
    const pending = pendingValues(report);
    if (!pending) return log("Every value is readable and already uses the current key.");
    return log(keys.previous ? `${pending} values to rewrite. To write: --apply --confirm-target=${target}`
      : `Every value is readable with the current key. ${pending} do not carry its identifier yet, which only a rotation adds.`);
  }
  log("Mode: apply");
  const report = await rotateDatabase(client, plan, keys, log);
  await compactFile(deps);
  printReport(report, log);
  log("Checked: every value is readable with the current key alone. DATA_ENCRYPTION_KEY_PREVIOUS can be removed.");
}
