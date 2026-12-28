import { basename } from "node:path";

/** The name to pass back in `--confirm-target`. It never includes credentials. */
export function databaseTargetName(url: string) {
  return url.startsWith("file:") ? basename(url.slice("file:".length)) : new URL(url).hostname;
}
