import { spawnSync } from "node:child_process";
import { test as base, expect } from "@playwright/test";
import { loginWithPin } from "./helpers/local-auth";
import { startFinanceServer } from "./helpers/server";
import type { FinanceServer } from "./helpers/contracts";

const test = base.extend<{ finance: FinanceServer }>({
  finance: [async ({}, deliver) => {
    const server = await startFinanceServer(true);
    try { await deliver(server); } finally { await server.close(); }
  }, { timeout: 60000 }],
});
test.use({ locale: "pt-BR" });

const encode = (fill: number) => Buffer.alloc(32, fill).toString("base64");
const oldKey = encode(9);
const newKey = encode(10);

function rotate(databaseUrl: string, ...flags: string[]) {
  return spawnSync(process.execPath, ["--import", "tsx", "scripts/rotate-key.ts", ...flags], {
    env: { ...process.env, DATABASE_URL: databaseUrl, TURSO_REPLICA_PATH: "", DATA_ENCRYPTION_KEY: newKey, DATA_ENCRYPTION_KEY_PREVIOUS: oldKey },
    encoding: "utf8",
  });
}

test("keeps the app usable before, during and after a key rotation", async ({ page, context, finance }) => {
  test.setTimeout(120000);
  const request = { headers: { Origin: finance.url } };
  const post = (path: string, data: object) => context.request.post(`${finance.url}${path}`, { ...request, data });
  const accounts = async () => (await (await context.request.get(`${finance.url}/api/accounts`)).json()).accounts.map((account: { name: string }) => account.name).sort();
  const expense = (accountId: string, description: string) => post("/api/transactions", { accountId, type: "expense", status: "posted", amountCents: 4590, description, transactionDate: "2026-07-10", competenceMonth: "2026-07" });
  await page.clock.setFixedTime(new Date("2026-07-16T12:00:00Z"));

  await loginWithPin(context, finance.url);
  const { account } = await (await post("/api/accounts", { name: "Conta antiga", type: "checking", initialBalanceCents: 100000 })).json();
  expect((await expense(account.id, "Mercado antigo")).status()).toBe(201);

  // Both keys configured, nothing rewritten yet: the old sessions end, the data and the unique names do not.
  await finance.restart({ DATA_ENCRYPTION_KEY: newKey, DATA_ENCRYPTION_KEY_PREVIOUS: oldKey });
  await page.goto(`${finance.url}/dashboard`);
  await expect(page).toHaveURL(/\/login/);
  await loginWithPin(context, finance.url);
  expect((await post("/api/accounts", { name: "Conta antiga", type: "checking", initialBalanceCents: 0 })).ok()).toBe(false);
  expect((await post("/api/accounts", { name: "Conta nova", type: "checking", initialBalanceCents: 0 })).status()).toBe(201);
  expect((await expense(account.id, "Mercado durante")).status()).toBe(201);

  await finance.restart({ DATA_ENCRYPTION_KEY: newKey }, (databaseUrl) => {
    expect(rotate(databaseUrl).stdout).toContain("nothing will be written");
    expect(rotate(databaseUrl, "--apply", "--confirm-target=other.db").status).toBe(1);
    const applied = rotate(databaseUrl, "--apply", "--confirm-target=finance.db");
    expect(applied.stderr).toBe("");
    expect(applied.stdout).toContain("DATA_ENCRYPTION_KEY_PREVIOUS can be removed.");
  });

  // Only the new key: the session signed with it is still valid, and so is the PIN.
  await page.goto(`${finance.url}/transactions?month=2026-07`);
  await expect(page).toHaveURL(/\/lock/);
  await page.getByLabel("PIN", { exact: true }).fill("123456");
  await page.getByRole("button", { name: "Destravar", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Pular configuração", exact: true }).click();
  expect(await accounts()).toEqual(["Conta antiga", "Conta nova"]);
  await page.goto(`${finance.url}/transactions?month=2026-07`);
  await expect(page.getByRole("row").filter({ hasText: "Mercado durante" })).toBeVisible();
  await page.getByRole("row").filter({ hasText: "Mercado antigo" }).getByRole("button", { name: "Editar lançamento" }).click();
  const dialog = page.getByRole("dialog", { name: "Editar lançamento", exact: true });
  await dialog.getByRole("textbox", { name: "Descrição", exact: true }).fill("Mercado editado");
  await dialog.getByRole("button", { name: "Salvar alterações", exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(page.getByRole("row").filter({ hasText: "Mercado editado" })).toBeVisible();
  expect((await post("/api/accounts", { name: "Conta antiga", type: "checking", initialBalanceCents: 0 })).ok()).toBe(false);
  // One expense from before the rotation and one from the middle of it, added up by the dashboard.
  await page.goto(`${finance.url}/dashboard?month=2026-07`);
  const result = page.getByRole("region", { name: "Resultado do mês" });
  const expenses = result.locator("dl > div").filter({ hasText: "Gastos variáveis" });
  await expect(expenses.getByRole("definition")).toHaveText(/−\s*R\$\s*91,80/);
  expect(finance.logs()).not.toContain("Encrypted content");
});
