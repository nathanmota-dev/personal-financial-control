import type { AiConfig } from "@/lib/interfaces/ai-categorization";

const LOOPBACK_HOST = /^(?:localhost|127(?:\.\d{1,3}){3}|\[::1\])$/;
/** Ollama forwards these models to its own servers, even when it is reached at a local address. */
const OLLAMA_CLOUD_MODEL = /[:-]cloud$/i;

/**
 * True only when nothing sent to the model leaves this computer. Another machine of the network counts as outside, and
 * so does any address that is not plainly the loopback one.
 */
export function staysOnThisMachine({ connection, model }: Pick<AiConfig, "connection" | "model">): boolean {
  if (connection.kind !== "local" || OLLAMA_CLOUD_MODEL.test(model)) return false;
  try {
    return LOOPBACK_HOST.test(new URL(connection.baseUrl).hostname);
  } catch {
    return false;
  }
}
