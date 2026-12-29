import { test as base, expect, type BrowserContext, type Page } from "@playwright/test";
import { financeDayOf } from "../../lib/utils/finance-date";
import { choose, saveDialog } from "./helpers/forms";
import { startFinanceServer } from "./helpers/server";
import { loginWithPin } from "./helpers/local-auth";
import type { FinanceServer } from "./helpers/contracts";

// Open Finance is unavailable in demo mode, so this flow needs an authenticated server.
const test = base.extend<{ finance: FinanceServer }>({
  finance: [async ({}, deliver) => {
    const server = await startFinanceServer(true);
    try { await deliver(server); } finally { await server.close(); }
  }, { timeout: 60000 }],
});
test.use({ locale: "pt-BR" });

async function connectAndSync(page: Page, context: BrowserContext, finance: FinanceServer) {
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

const openFinanceTab = async (page: Page, finance: FinanceServer) => {
  await page.goto(`${finance.url}/settings`);
  await page.getByRole("tab", { name: "Open Finance", exact: true }).click();
};

test("adds a connection, links an account and records a sync with Pluggy stubbed", async ({ page, context, finance }) => {
  await connectAndSync(page, context, finance);
  const result = page.getByRole("status", { name: "Última sincronização" });
  await expect(result).toContainText("3 lançamentos comuns · 1 pagamentos de fatura");
  await page.reload();
  await page.getByRole("tab", { name: "Open Finance", exact: true }).click();
  await expect(page.getByRole("status", { name: "Última sincronização" })).toContainText("Concluída");
  await expect(page.getByLabel("Conta local de Conta remota")).not.toContainText("Selecione uma conta");
  const month = new Date().toISOString().slice(0, 7);
  await page.goto(`${finance.url}/transactions?month=${month}`);
  await expect(page.getByText("Mercado E2E").first()).toBeVisible();
  await expect(page.getByText("Salário E2E").first()).toBeVisible();
  await expect(page.getByText("PAGAMENTO FATURA E2E")).toHaveCount(0);
  await expect(page.getByText("R$ 1.000,00").first()).toBeVisible();
  await expect(page.getByText("R$ 45,90").first()).toBeVisible();
  expect(finance.logs()).not.toMatch(/e2e-secret|e2e-api-key/);
});

test("compares the app with the bank balance without changing anything, and dates it on the dashboard", async ({ page, context, finance }) => {
  await connectAndSync(page, context, finance);
  await page.goto(`${finance.url}/settings`);
  const row = page.locator("li, article, div").filter({ has: page.getByText("Conta local E2E", { exact: true }) }).filter({ hasText: "Diferença" }).last();
  await expect(row).toContainText("R$ 650,50");
  await expect(row).toContainText("-R$ 249,50");
  await expect(row.getByRole("button", { name: /Ajustar/ })).toHaveCount(0);
  await page.goto(`${finance.url}/dashboard`);
  await expect(page.getByRole("region", { name: "Saldo previsto" })).toContainText("Parte do saldo do banco de");
  await page.getByRole("region", { name: "Saldo previsto" }).getByText("Ver detalhes").click();
  await expect(page.getByText(/^Dados do banco atualizados em/)).toBeVisible();
});

test("warns about an overdue bill, which can be marked as paid without an entry and undone", async ({ page, context, finance }) => {
  await connectAndSync(page, context, finance);
  const yesterday = financeDayOf(new Date(Date.now() - 86_400_000));
  await page.goto(`${finance.url}/recurring?month=${yesterday.slice(0, 7)}`);
  await page.getByRole("button", { name: "Nova recorrência", exact: true }).first().click();
  const dialog = page.getByRole("dialog", { name: "Nova recorrência", exact: true });
  await dialog.getByRole("textbox", { name: "Nome da recorrência" }).fill("Aluguel E2E");
  await choose(dialog, "Tipo de recorrência", "Despesa");
  await dialog.getByRole("textbox", { name: /Valor/ }).fill("77,00");
  await dialog.getByRole("button", { name: "Dia do lançamento" }).click();
  await page.getByRole("group", { name: "Dias do mês" }).getByRole("button", { name: `Dia ${Number(yesterday.slice(8))}`, exact: true }).click();
  await dialog.getByLabel("Diferença de valor aceita (%)").fill("5");
  await saveDialog(dialog, "Criar recorrência");

  await page.goto(`${finance.url}/dashboard`);
  const warning = page.getByRole("region", { name: "Contas vencidas sem pagamento reconhecido" });
  await expect(warning).toContainText("Aluguel E2E");
  const forecast = page.getByRole("region", { name: "Saldo previsto" });
  await expect(forecast).toContainText("R$ 650,50");
  await warning.getByRole("button", { name: "Marcar Aluguel E2E como paga" }).click();
  await expect(warning).toHaveCount(0);
  await page.reload();
  await expect(forecast).toContainText("R$ 650,50");
  await expect(warning).toHaveCount(0);
  const { transactions } = await (await context.request.get(`${finance.url}/api/transactions`)).json();
  expect(transactions.filter((row: { description: string }) => row.description === "Aluguel E2E")).toEqual([]);

  await page.goto(`${finance.url}/recurring?month=${yesterday.slice(0, 7)}`);
  await page.getByRole("button", { name: /^Desfazer pagamento de Aluguel E2E/ }).click();
  await expect(page.getByRole("button", { name: /^Marcar Aluguel E2E como paga/ })).toBeVisible();
  await page.goto(`${finance.url}/dashboard`);
  await expect(warning).toContainText("Aluguel E2E");
});

test("categorizes a pending description and updates the matching rows and report totals", async ({ page, context, finance }) => {
  await connectAndSync(page, context, finance);
  const month = new Date().toISOString().slice(0, 7);
  const groupCards = () => page.getByRole("region", { name: "Totais por grupo de despesa" });
  await page.goto(`${finance.url}/reports?mode=monthly&period=${month}`);
  await expect(groupCards()).toContainText(/Gastos variáveis.*0,00/);
  await expect(page.getByRole("region", { name: "Sem classificação", exact: true })).toContainText("100,00");

  await openFinanceTab(page, finance);
  const select = page.getByLabel("Categoria de MERCADO E2E", { exact: true });
  await expect(page.getByText(/Despesa · 2 lançamentos/)).toContainText("R$ 100,00");
  await choose(page.locator("body"), "Categoria de MERCADO E2E", "Alimentação");
  await expect(select).toHaveCount(0);
  await expect(page.getByLabel("Categoria de SALARIO E2E", { exact: true })).toBeVisible();

  await page.goto(`${finance.url}/transactions?month=${month}&uncategorized=true`);
  await expect(page.getByText("Salário E2E").first()).toBeVisible();
  await expect(page.getByText("Mercado E2E")).toHaveCount(0);
  await expect(page.getByText("MERCADO E2E PARC 02/03")).toHaveCount(0);

  await page.goto(`${finance.url}/transactions?month=${month}`);
  await expect(page.getByText("Mercado E2E").first()).toBeVisible();
  await expect(page.getByText("MERCADO E2E PARC 02/03").first()).toBeVisible();
  await expect(page.getByText("Alimentação").first()).toBeVisible();

  await page.goto(`${finance.url}/reports?mode=monthly&period=${month}`);
  await expect(groupCards()).toContainText(/Gastos variáveis.*100,00/);
  await expect(page.getByRole("region", { name: "Sem classificação", exact: true })).toHaveCount(0);
});
