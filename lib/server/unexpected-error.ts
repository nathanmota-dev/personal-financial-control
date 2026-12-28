const MAX_MESSAGE_LENGTH = 200;
const MAX_STACK_FRAMES = 6;
const MAX_CAUSES = 3;

/**
 * An error message can quote what was being read or written, so quoted text, query strings and every digit are
 * masked. Database errors list the bound values from the second line on, and only the first one is kept.
 */
function safeMessage(message: string) {
  return message.split("\n", 1)[0]
    .replace(/\bparams:.*$/i, "params: …")
    .replace(/(["'`“‘]).*(["'`”’])/g, "$1…$2")
    .replace(/\?\S*=\S*/g, "?…")
    .replace(/\d/g, "#")
    .slice(0, MAX_MESSAGE_LENGTH);
}

function stackFrames(error: Error) {
  return (error.stack ?? "").split("\n").map((line) => line.trim()).filter((line) => /^at .*:\d+:\d+\)?$/.test(line)).slice(0, MAX_STACK_FRAMES);
}

function describeError(error: unknown, depth = 0): string {
  if (!(error instanceof Error)) return `non-error value (${typeof error})`;
  const code = "code" in error && typeof error.code === "string" ? ` [${safeMessage(error.code)}]` : "";
  const summary = [`${error.name}${code}: ${safeMessage(error.message)}`, ...stackFrames(error)].join("\n    ");
  return error.cause && depth < MAX_CAUSES ? `${summary}\n  caused by ${describeError(error.cause, depth + 1)}` : summary;
}

/** Keeps the technical details of a failure on the server, while the response carries only a fixed text. */
export function logUnexpectedError(context: string, error: unknown) {
  console.error(`[${context}] ${describeError(error)}`);
}
