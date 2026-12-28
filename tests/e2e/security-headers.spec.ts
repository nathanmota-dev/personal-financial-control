import { test as base, type Page } from "@playwright/test";

import { test, expect } from "./helpers/fixture";
import { loginWithPin } from "./helpers/local-auth";
import { startFinanceServer } from "./helpers/server";

// Demo mode has no login, so refusals need an authenticated server.
const authenticated = base.extend({ locale: "pt-BR" });

const routes = [
  "/dashboard", "/transactions", "/credit-card", "/recurring", "/projected-balance", "/predictability", "/budgets", "/reports", "/goals", "/housing",
  "/investments", "/investments/portfolio", "/reserve", "/calculators", "/calculators/net-salary", "/calculators/compound-interest",
  "/calculators/pj-income", "/account", "/settings", "/login", "/unknown-page",
];

const common = {
  "x-frame-options": "DENY",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": expect.stringContaining("camera=()"),
};

/** Collects what the browser blocked. The function survives navigations, and the listener starts before the page's scripts. */
async function recordViolations(page: Page) {
  const violations: string[] = [];
  await page.exposeFunction("reportViolation", (violation: string) => { violations.push(violation); });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      (window as unknown as { reportViolation: (value: string) => void }).reportViolation(`${location.pathname} ${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  return violations;
}

test("every route runs under a strict policy without violations", async ({ page }) => {
  test.setTimeout(120_000);
  const violations = await recordViolations(page);
  const nonces = new Set<string>();
  for (const route of routes) {
    const response = (await page.goto(route))!;
    const headers = response.headers();
    expect(headers, route).toMatchObject(common);
    expect(headers["content-security-policy"], route).toContain("frame-ancestors 'none'");
    expect(headers["content-security-policy"], route).not.toMatch(/unsafe-eval|upgrade-insecure/);
    expect(headers["strict-transport-security"], route).toBeUndefined();
    nonces.add(/'nonce-([^']+)'/.exec(headers["content-security-policy"])![1]);
    await page.waitForLoadState("load");
    await expect(page.locator("html"), route).toHaveClass(/\b(light|dark)\b/);
  }
  expect(nonces.size).toBe(routes.length);
  expect(violations).toEqual([]);
  // Proves that the recorder works and that injected markup cannot run.
  const ran = await page.evaluate(async () => {
    const element = document.createElement("div");
    element.innerHTML = `<img src="/icon.png" onload="window.injected = true">`;
    document.body.append(element);
    await new Promise((resolve) => setTimeout(resolve, 500));
    return "injected" in window;
  });
  expect(ran).toBe(false);
  expect(violations.join()).toContain("script-src-attr");
});

test("API, files and redirects carry the headers and load nothing", async ({ request }) => {
  for (const [path, status] of [["/api/accounts", 200], ["/api/pin", 404], ["/icon.png", 200], ["/investments/emergency-reserve?a=1", 308]] as const) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(status);
    expect(response.headers(), path).toMatchObject(common);
    expect(response.headers()["content-security-policy"], path).toContain("frame-ancestors 'none'");
    if (status === 308) expect(response.headers().location).toMatch(/\/reserve\?a=1$/);
  }
});

authenticated("refusals, login redirects and the locked app are protected too", async ({ page, context }) => {
  test.setTimeout(120_000);
  const server = await startFinanceServer(true);
  try {
    for (const [path, status] of [["/api/accounts", 401], ["/dashboard", 307]] as const) {
      const response = await context.request.get(server.url + path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(status);
      expect(response.headers(), path).toMatchObject({ ...common, "content-security-policy": expect.stringContaining("default-src 'none'") });
    }
    const refused = await context.request.post(`${server.url}/dashboard`, { headers: { Origin: "http://evil.test" }, maxRedirects: 0 });
    expect(refused.headers()).toMatchObject(common);
    const violations = await recordViolations(page);
    const login = (await page.goto(`${server.url}/login`))!;
    expect(login.headers()["content-security-policy"]).toContain("script-src 'self' 'nonce-");
    await loginWithPin(context, server.url);
    await page.goto(`${server.url}/settings`);
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.goto(`${server.url}/lock`);
    await page.waitForLoadState("load");
    expect(violations).toEqual([]);
  } finally {
    await server.close();
  }
});
