import { createClient } from "@libsql/client";

import { keepAliveFetch } from "@/lib/db/keep-alive-fetch";
import { reserveLocalFile } from "@/lib/db/key-rotation/database";
import { parseKeyRotationArgs, runKeyRotation } from "@/lib/db/key-rotation/cli";
import { keyRotationSettings } from "@/lib/db/key-rotation/settings";
import { getServerEnv } from "@/lib/env";

async function main() {
  const command = parseKeyRotationArgs(process.argv.slice(2));
  const settings = keyRotationSettings(getServerEnv(), command.apply);
  const client = createClient({ url: settings.databaseUrl, authToken: settings.token, fetch: keepAliveFetch });
  try {
    if (settings.databaseFile) await reserveLocalFile(client);
    await runKeyRotation(command, { client, settings, log: console.log });
  } finally { client.close(); }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "The key rotation failed.");
  process.exitCode = 1;
});
