/**
 * Zod tries `new Function` once to choose a faster parser. The Content-Security-Policy blocks it, and the browser would
 * report a violation on every page. This is what `z.config({ jitless: true })` sets, without loading Zod where no page uses it.
 */
const scope = globalThis as typeof globalThis & { __zod_globalConfig?: { jitless?: boolean } };
scope.__zod_globalConfig ??= {};
scope.__zod_globalConfig.jitless = true;

export {};
