import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// The plugin only adds the translation alias, and loads a native compiler.
vi.mock("next-intl/plugin", () => ({ default: () => (config: unknown) => config }));
import nextConfig from "@/next.config";
import { buildContentSecurityPolicy, createNonce, firebaseAuthOrigin } from "@/lib/security/content-security-policy";
import { NON_DOCUMENT_CSP, securityHeaders } from "@/lib/security/headers";
import { proxy } from "@/proxy";

const origin = "http://127.0.0.1:3007";
const environment = {
  DEMO_MODE: "false", NODE_ENV: "production", APP_URL: origin, DATA_ENCRYPTION_KEY: Buffer.alloc(32, 9).toString("base64"),
  FIREBASE_PROJECT_ID: "test", NEXT_PUBLIC_FIREBASE_PROJECT_ID: "test", NEXT_PUBLIC_FIREBASE_API_KEY: "key",
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "test.firebaseapp.com", NEXT_PUBLIC_FIREBASE_APP_ID: "test",
  FIREBASE_CLIENT_EMAIL: "admin@test", FIREBASE_PRIVATE_KEY: "key",
};
const get = (path: string, headers: Record<string, string> = {}) => proxy(new NextRequest(origin + path, { headers: { host: "127.0.0.1:3007", ...headers } }));
const directive = (policy: string, name: string) => policy.split("; ").find((entry) => entry.startsWith(`${name} `)) ?? "";

beforeEach(() => { for (const [key, value] of Object.entries(environment)) vi.stubEnv(key, value); });
afterEach(() => { vi.unstubAllEnvs(); });

describe("security headers of every response", () => {
  it("are registered for all paths, without anything that needs https", async () => {
    const rules = await nextConfig.headers!();
    expect(rules).toEqual([{ source: "/:path*", headers: securityHeaders }]);
    const values = Object.fromEntries(securityHeaders.map(({ key, value }) => [key, value]));
    expect(values).toMatchObject({ "X-Frame-Options": "DENY", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" });
    expect(values["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(values["Permissions-Policy"]).toContain("camera=()");
    expect(JSON.stringify(securityHeaders)).not.toMatch(/Strict-Transport|upgrade-insecure/i);
  });

  it("leave no redirect to next.config.ts, which would send it without them", () => {
    expect(nextConfig.redirects).toBeUndefined();
  });
});

describe("page policy", () => {
  const build = (overrides = {}) => buildContentSecurityPolicy({ nonce: "abc", authOrigin: "https://test.firebaseapp.com", development: false, ...overrides });

  it("allows only scripts with the nonce, and what the Google popup needs", () => {
    const policy = build();
    expect(directive(policy, "script-src")).toBe("script-src 'self' 'nonce-abc' 'strict-dynamic' https://apis.google.com https://www.gstatic.com");
    expect(directive(policy, "frame-src")).toBe("frame-src https://test.firebaseapp.com");
    expect(directive(policy, "connect-src")).toContain("https://identitytoolkit.googleapis.com");
    expect(directive(policy, "frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(policy).not.toMatch(/unsafe-eval|upgrade-insecure|ws:/);
  });

  it("mentions no Google origin without Firebase, and allows eval only in development", () => {
    expect(build({ authOrigin: null })).not.toContain("google");
    expect(directive(build({ authOrigin: null }), "frame-src")).toBe("frame-src 'none'");
    expect(directive(build({ development: true }), "script-src")).toContain("'unsafe-eval'");
    expect(directive(build({ development: true }), "connect-src")).toContain("ws:");
  });

  it("creates a different nonce each time", () => {
    expect(createNonce()).toMatch(/^[A-Za-z0-9+/=]{40,}$/);
    expect(createNonce()).not.toBe(createNonce());
  });

  it.each(["", "  ", "a.com; script-src *", "https://a.com", "a.com/path", "a b.com", "'self'"])("ignores the sign-in domain %j", (domain) => {
    expect(firebaseAuthOrigin(domain)).toBeNull();
  });

  it("accepts a plain sign-in domain", () => {
    expect(firebaseAuthOrigin(" Auth.Example.com ")).toBe("https://auth.example.com");
    expect(firebaseAuthOrigin()).toBe("https://test.firebaseapp.com");
  });
});

it("keeps Zod from probing eval in the browser, which the policy would report", async () => {
  await import("@/instrumentation-client");
  const { z } = await import("zod");
  expect(z.config().jitless).toBe(true);
  expect(z.object({ a: z.number() }).parse({ a: 1 })).toEqual({ a: 1 });
  z.config({ jitless: undefined });
});

describe("proxy", () => {
  it("gives a page a fresh nonce and hands the same policy to the render", async () => {
    const [first, second] = [await get("/login"), await get("/login", { "x-nonce": "forged", "content-security-policy": "script-src *" })];
    for (const response of [first, second]) {
      const policy = response.headers.get("content-security-policy")!;
      expect(response.headers.get("x-middleware-request-content-security-policy")).toBe(policy);
      expect(policy).toContain(`'nonce-${response.headers.get("x-middleware-request-x-nonce")}'`);
    }
    expect(first.headers.get("content-security-policy")).not.toBe(second.headers.get("content-security-policy"));
  });

  it("leaves refusals, redirects, files and the API with the policy of next.config.ts", async () => {
    for (const path of ["/api/accounts", "/dashboard", "/_next/static/a.js", "/api/mcp"]) {
      expect((await get(path)).headers.get("content-security-policy"), path).toBeNull();
    }
    expect(NON_DOCUMENT_CSP).toContain("default-src 'none'");
  });

  it("moves the old reserve address keeping the query, also in demo mode", async () => {
    vi.stubEnv("DEMO_MODE", "true");
    const response = await get("/investments/emergency-reserve?a=1");
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toMatch(/\/reserve\?a=1$/);
    expect((await get("/dashboard")).headers.get("content-security-policy")).not.toContain("google");
  });

  it("asks for a login before revealing the moved address", async () => {
    const response = await get("/investments/emergency-reserve");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain("/login?next=%2Finvestments%2Femergency-reserve");
  });
});
