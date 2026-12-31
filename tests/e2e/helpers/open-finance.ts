import { test as base, expect, type BrowserContext, type Page } from "@playwright/test";
import { choose } from "./forms";
import { startFinanceServer } from "./server";
import { loginWithPin } from "./local-auth";
import type { FinanceServer } from "./contracts";

// Open Finance is unavailable in demo mode, so this flow needs an authenticated server.
export const test = base.extend<{ finance: FinanceServer }>({
  finance: [async ({}, deliver) => {
    const server = await startFinanceServer(true);
    try { await deliver(server); } finally { await server.close(); }
  }, { timeout: 60000 }],
});
export async function connectAndSync(page: Page, context: BrowserContext, finance: FinanceServer) {
  await loginWithPin(context, finance.url);
  const created = await context.request.post(`${finance.url}/api/accounts`, { headers: { Origin: finance.url }, data: { name: "Conta local E2E", type: "checking", initialBalanceCents: 0 } });
  expect(created.status()).toBeLessThan(300);
  await page.goto(`${finance.url}/settings`);
  await page.getByRole("dialog").getByRole("button", { name: "Pular configuração", exact: true }).click();
  await page.goto(`${finance.url}/settings`);
  await page.getByRole("tab", { name: "Open Finance", exact: true }).click();
  await page.getByLabel("Nome do banco").fill("Banco E2E");
  await page.getByLabel("Item ID").fill("11111111-2222-3333-4444-555555555555");
  await page.getByRole("button", { name: "Adicionar conexão", exact: true }).click();
  await expect(page.getByText("Conta remota", { exact: true })).toBeVisible();
  await choose(page.locator("body"), "Conta local de Conta remota", "Conta local E2E");
  await page.getByRole("button", { name: "Vincular conta", exact: true }).click();
  await expect(page.getByText("Vinculada", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Sincronizar bancos", exact: true }).click();
  const result = page.getByRole("status", { name: "Última sincronização" });
  await expect(result).toContainText("Concluída");
  await expect(result).toContainText("1 conexões · 1 contas · 0 falhas");
}
