import type { ContentSecurityPolicyOptions } from "@/lib/interfaces/security";

/** Read by the root layout, to authorize the inline theme script. */
export const NONCE_HEADER = "x-nonce";

/** The SDK loads its popup helper from the first origin, which loads the rest of itself. Older browsers ignore the nonce trust and need the list. */
const FIREBASE_SCRIPTS = ["https://apis.google.com", "https://www.gstatic.com"];
const FIREBASE_APIS = ["https://identitytoolkit.googleapis.com", "https://securetoken.googleapis.com", "https://www.googleapis.com", "https://apis.google.com"];
const PROFILE_PHOTOS = "https://*.googleusercontent.com";

export function createNonce() {
  return Buffer.from(crypto.randomUUID()).toString("base64");
}

/**
 * The project's sign-in domain, which the SDK opens in a hidden frame. Anything but a plain host is ignored.
 * The build fixes this value, here and in the browser bundle, so the policy always matches what the page opens.
 */
export function firebaseAuthOrigin(domain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN): string | null {
  const host = domain?.trim().toLowerCase();
  return host && /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::\d{1,5})?$/.test(host) ? `https://${host}` : null;
}

/**
 * Scripts run only with this response's nonce, or when a script that has it loads them. Styles keep 'unsafe-inline':
 * React style attributes, the chart theme and the dialog, toast and carousel libraries write inline styles, and a
 * nonce cannot authorize a style attribute.
 */
export function buildContentSecurityPolicy({ nonce, authOrigin, development }: ContentSecurityPolicyOptions): string {
  const google = authOrigin !== null;
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // React rebuilds server error stacks with eval, in development only.
    "script-src": ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...(google ? FIREBASE_SCRIPTS : []), ...(development ? ["'unsafe-eval'"] : [])],
    "script-src-attr": ["'none'"],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", ...(google ? [PROFILE_PHOTOS] : [])],
    "font-src": ["'self'"],
    "connect-src": ["'self'", ...(google ? FIREBASE_APIS : []), ...(development ? ["ws:"] : [])],
    "frame-src": authOrigin ? [authOrigin] : ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  return Object.entries(directives).map(([name, sources]) => `${name} ${sources.join(" ")}`).join("; ");
}
