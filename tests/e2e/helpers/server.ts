import { spawn, spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { once } from "node:events";
import type { FinanceServer } from "./contracts";

export async function startFinanceServer(authenticated = false): Promise<FinanceServer> {
  const root = process.cwd();
  const standalone = path.join(root, ".next/standalone");
  const directory = await mkdtemp(path.join(tmpdir(), "pfc-e2e-"));
  const port = process.env.PFC_E2E_FINANCE_PORT ?? "3101";
  const url = `http://localhost:${port}`;
  let output = "";
  try {
    await cp(
      path.join(root, ".next/static"),
      path.join(standalone, ".next/static"),
      { recursive: true },
    );
    await cp(
      path.join(standalone, "server.js"),
      path.join(directory, "server.js"),
    );
    await cp(
      path.join(standalone, "package.json"),
      path.join(directory, "package.json"),
    );
    for (const [source, name] of [
      [path.join(standalone, "node_modules"), "node_modules"],
      [path.join(standalone, ".next"), ".next"],
      [path.join(root, "drizzle"), "drizzle"],
      [path.join(root, "public"), "public"],
    ]) {
      await symlink(source, path.join(directory, name), "dir");
    }
    await mkdir(path.join(directory, "tmp"));
    const control = path.join(directory, "brapi.json");
    await writeFile(control, "{}");
    const databaseUrl = `file:${path.join(directory, "finance.db")}`;
    if (authenticated) {
      const migration = spawnSync(process.execPath, ["--import", "tsx", "tests/e2e/helpers/auth-database.ts"], {
        cwd: root,
        env: { ...process.env, DATABASE_URL: databaseUrl, DATA_ENCRYPTION_KEY: Buffer.alloc(32, 9).toString("base64") },
        encoding: "utf8",
      });
      if (migration.status !== 0) throw new Error(migration.stderr);
    }
    const launch = (environment: Record<string, string> = {}) => spawn(
      process.execPath,
      ["--import", path.join(root, "tests/e2e/helpers/brapi.mjs"), ...(authenticated ? ["--import", path.join(root, "tests/e2e/helpers/firebase.mjs"), "--import", path.join(root, "tests/e2e/helpers/pluggy.mjs")] : ["--import", path.join(root, "tests/e2e/helpers/demo-clock.mjs")]), "server.js"],
      {
        cwd: directory,
        env: {
          ...process.env,
          NODE_ENV: "production",
          DEMO_MODE: String(!authenticated),
          APP_URL: url,
          PORT: port,
          HOSTNAME: "127.0.0.1",
          TMPDIR: path.join(directory, "tmp"),
          DATABASE_URL: databaseUrl,
          // Never send E2E data to the AI provider a developer's .env may configure.
          AI_PROVIDER: "",
          AI_MODEL: "",
          AI_API_KEY: "",
          ...(authenticated ? {
            FIREBASE_PROJECT_ID: "onboarding-test", NEXT_PUBLIC_FIREBASE_PROJECT_ID: "onboarding-test",
            NEXT_PUBLIC_FIREBASE_API_KEY: "test", NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "test.firebaseapp.com", NEXT_PUBLIC_FIREBASE_APP_ID: "test",
            FIREBASE_CLIENT_EMAIL: "test@example.test", FIREBASE_PRIVATE_KEY: "test",
            PLUGGY_CLIENT_ID: "e2e-client", PLUGGY_CLIENT_SECRET: "e2e-secret",
          } : {}),
          TOKEN: "e2e-unused-token",
          DATA_ENCRYPTION_KEY: Buffer.alloc(32, 9).toString("base64"),
          BRAPI_API_TOKEN: "e2e-test-token",
          BRAPI_E2E_CONTROL: control,
          DATA_ENCRYPTION_KEY_PREVIOUS: "",
          INVESTMENT_QUOTE_MIN_INTERVAL_MINUTES: "0",
          ...environment,
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let child: ReturnType<typeof launch>;
    let spawnError: Error | undefined;
    const start = (environment?: Record<string, string>) => {
      child = launch(environment);
      for (const stream of [child.stdout, child.stderr]) stream.on("data", (data) => {
        output = (output + data.toString()).slice(-200000);
      });
      child.on("error", (error) => {
        spawnError = error;
      });
    };
    start();
    const stop = async () => {
      if (child.exitCode === null && child.signalCode === null) {
        const exited = once(child, "exit");
        child.kill("SIGTERM");
        const timer = setTimeout(() => child.kill("SIGKILL"), 5000);
        try {
          await exited;
        } finally {
          clearTimeout(timer);
        }
      }
    };
    const close = async () => {
      await stop();
      await rm(directory, { recursive: true, force: true });
    };
    const ready = async () => {
      const deadline = Date.now() + 45000;
      while (Date.now() < deadline) {
        if (spawnError || child.exitCode !== null)
          throw spawnError ?? new Error(`Finance server exited: ${output}`);
        try {
          const response = await fetch(`${url}${authenticated ? "/login" : "/api/accounts"}`, {
            signal: AbortSignal.timeout(1500),
          });
          if (response.ok && (authenticated || (await response.json()).accounts.length === 7))
            return;
        } catch {
          /* Poll readiness of the actual database-backed route. */
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      throw new Error(`Finance server was not ready: ${output}`);
    };
    try {
      await ready();
      return {
        url,
        directory,
        logs: () => output,
        market: async (response) => {
          await writeFile(control, JSON.stringify(response));
        },
        restart: async (environment, maintenance) => {
          await stop();
          maintenance?.(databaseUrl);
          start(environment);
          await ready();
        },
        close,
      };
    } catch (error) {
      await close();
      throw error;
    }
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}
