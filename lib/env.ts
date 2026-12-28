import * as nextEnv from "@next/env";
import { z } from "zod";

const loadEnvConfig = nextEnv.loadEnvConfig ?? (nextEnv as unknown as { default: typeof nextEnv }).default.loadEnvConfig;

loadEnvConfig(process.cwd());

const optionalCredential = z
  .string()
  .transform((value) => value.trim() || undefined)
  .optional();

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DEMO_MODE: z
    .string()
    .optional()
    .transform((value) => {
      if (value === undefined || value.trim() === "") {
        return false;
      }

      const normalized = value.trim().toLowerCase();

      if (["true", "1", "yes", "on"].includes(normalized)) {
        return true;
      }

      if (["false", "0", "no", "off"].includes(normalized)) {
        return false;
      }

      throw new Error("DEMO_MODE must be a boolean value.");
    }),
  DATABASE_URL: z
    .string()
    .min(1, "DATABASE_URL is required")
    .or(z.string().startsWith("file:"))
    .optional(),
  TOKEN: z.string().min(1).optional(),
  TURSO_DATABASE_URL: z.string().min(1).optional(),
  TURSO_AUTH_TOKEN: z.string().min(1).optional(),
  // Empty disables the replica, so a test or shell can switch it off over a developer's .env.
  TURSO_REPLICA_PATH: optionalCredential,
  TURSO_SYNC_INTERVAL: z.coerce.number().int().min(1).max(86400).default(30),
  DATA_ENCRYPTION_KEY: z.string().min(1).optional(),
  // Only during a key rotation: reads what the new key has not rewritten yet. See docs/troca-de-chave.md.
  DATA_ENCRYPTION_KEY_PREVIOUS: optionalCredential,
  BRAPI_API_TOKEN: z.string().min(1).optional(),
  INVESTMENT_QUOTE_MIN_INTERVAL_MINUTES: z.coerce.number().int().nonnegative().default(30),
  PLUGGY_CLIENT_ID: optionalCredential,
  PLUGGY_CLIENT_SECRET: optionalCredential,
  // Optional AI categorization. Validated by `getAiConfig`, so a bad value disables the feature instead of the app.
  AI_PROVIDER: optionalCredential,
  AI_MODEL: optionalCredential,
  AI_API_KEY: optionalCredential,
  // Address of a local provider such as Ollama; empty uses its default (http://localhost:11434).
  AI_BASE_URL: optionalCredential,
});

export type ServerEnv = z.infer<typeof serverEnvSchema> & {
  DATABASE_URL: string;
};

export function getServerEnv(): ServerEnv {
  const parsed = serverEnvSchema.safeParse(process.env);

  if (!parsed.success) {
    throw new Error(
      `Invalid server environment: ${parsed.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join(", ")}`
    );
  }

  if (!parsed.data.DEMO_MODE && !parsed.data.DATA_ENCRYPTION_KEY) {
    throw new Error("Invalid server environment: DATA_ENCRYPTION_KEY: Required");
  }

  const url =
    parsed.data.DEMO_MODE
      ? "file::memory:"
      : parsed.data.DATABASE_URL ??
        parsed.data.TURSO_DATABASE_URL ??
        (parsed.data.NODE_ENV === "test"
          ? "file:./.tmp/test.db"
          : "file:./.local/personal-finance.db");
  const token = url.startsWith("file:")
    ? undefined
    : parsed.data.TOKEN ?? parsed.data.TURSO_AUTH_TOKEN;

  if (!parsed.data.DEMO_MODE && parsed.data.TURSO_REPLICA_PATH) {
    if (!/^(libsql|https):\/\//.test(url) || !token) {
      throw new Error("TURSO_REPLICA_PATH requires a remote database URL and authentication token.");
    }
    if (/[:\u0000]/.test(parsed.data.TURSO_REPLICA_PATH)) {
      throw new Error("TURSO_REPLICA_PATH must be a filesystem path, not a database URL.");
    }
  }

  return {
    ...parsed.data,
    DATABASE_URL: url,
    TOKEN: token,
  };
}
