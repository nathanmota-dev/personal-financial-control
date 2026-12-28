import type { SecurityHeader } from "@/lib/interfaces/security";

/** Browser features the app never uses. Copying the MCP token needs the clipboard, so only the app itself may write. */
const PERMISSIONS_POLICY = [
  ...["accelerometer", "bluetooth", "browsing-topics", "camera", "clipboard-read", "display-capture", "geolocation", "gyroscope",
    "hid", "magnetometer", "microphone", "midi", "payment", "serial", "usb", "xr-spatial-tracking"].map((feature) => `${feature}=()`),
  "clipboard-write=(self)",
].join(", ");

/** For everything that is not a page: JSON, downloads, static files, redirects and refusals never load anything. */
export const NON_DOCUMENT_CSP = "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/**
 * Sent on every response by next.config.ts, which also covers the redirects that never reach the proxy. The proxy
 * replaces the policy on pages with one that has a nonce.
 * No HSTS and no upgrade-insecure-requests: the app is served over plain http on the loopback address.
 */
export const securityHeaders: SecurityHeader[] = [
  { key: "Content-Security-Policy", value: NON_DOCUMENT_CSP },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Keeps the origin on requests to Google, which a Firebase API key restricted by HTTP referrer needs.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
];
