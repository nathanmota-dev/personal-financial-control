import { expect, type Page } from "@playwright/test";
import { choose } from "./helpers/forms";
import { loginWithPin } from "./helpers/local-auth";
import { connectAndSync, test } from "./helpers/open-finance";

test.use({ locale: "pt-BR" });

const month = new Date().toISOString().slice(0, 7);
const rows = (page: Page) => page.getByRole("table").getByRole("row");
const dialog = (page: Page, name: string) => page.getByRole("dialog", { name });

async function search(page: Page, text: string, count: number) {
  await page.getByRole("searchbox", { name: "Buscar lançamentos" }).fill(text);
  await expect(rows(page)).toHaveCount(count);
}

async function undoLatest(page: Page, url: string) {
  await page.goto(`${url}/settings/history`);
  await page.getByRole("button", { name: "Desfazer", exact: true }).first().click();
  await dialog(page, "Desfazer alteração").getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect(page.getByText("Reversão", { exact: true })).toHaveCount(1);
}

test("searches, categorizes several entries and manages the rule that comes from it", async ({ page, context, finance }) => {
  await connectAndSync(page, context, finance);
  await page.goto(`${finance.url}/transactions?month=${month}`);
  await expect(rows(page)).toHaveCount(3);
  await search(page, "45,90", 1);
  await search(page, "salario", 1);
  await search(page, "MERCADO", 2);
  await expect(page).toHaveURL(/[?&]q=MERCADO/);
  await page.reload();
  await expect(rows(page)).toHaveCount(2);

  await page.getByRole("button", { name: "Selecionar vários" }).click();
  await page.getByRole("checkbox", { name: "Selecionar todos" }).click();
  await page.getByRole("button", { name: "Alterar categoria" }).click();
  const bulk = dialog(page, "Alterar categoria");
  await choose(page.locator("body"), "Nova categoria", "Alimentação");
  await expect(bulk.getByRole("radio", { name: "Estes e os próximos" })).toBeChecked();
  await bulk.getByRole("button", { name: "Alterar categoria" }).click();
  await expect(bulk).toHaveCount(0);
  await expect(rows(page).filter({ hasText: "Alimentação" })).toHaveCount(2);

  await page.goto(`${finance.url}/settings`);
  await page.getByRole("link", { name: "Regras de categoria" }).click();
  const rule = page.getByRole("listitem").filter({ hasText: "MERCADO E2E" });
  await expect(rule).toContainText("Igual · Despesa");
  await rule.getByRole("button", { name: "Editar regra" }).click();
  const form = dialog(page, "Editar regra");
  await choose(page.locator("body"), "Tipo de comparação", "Contém");
  await form.getByLabel("Texto do banco").fill("pi");
  await form.getByRole("button", { name: "Salvar regra" }).click();
  await expect(form.getByRole("alert")).toContainText("pelo menos 3");
  await form.getByLabel("Texto do banco").fill("mercado");
  await form.getByRole("button", { name: "Salvar regra" }).click();
  const contains = page.getByRole("listitem").filter({ hasText: "Contém · Despesa" });
  await expect(contains).toContainText("MERCADO");
  await contains.getByRole("button", { name: "Excluir regra" }).click();
  await dialog(page, "Excluir regra").getByRole("button", { name: "Excluir", exact: true }).click();
  await expect(contains).toHaveCount(0);
});

test("marks a refund that survives a sync and can be undone", async ({ page, context, finance }) => {
  await connectAndSync(page, context, finance);
  await page.goto(`${finance.url}/transactions?month=${month}&q=salario`);
  await rows(page).getByRole("button", { name: "Editar lançamento" }).click();
  await choose(page.locator("body"), "Estorno", "Alimentação");
  await dialog(page, "Editar lançamento").getByRole("button", { name: "Salvar alterações" }).click();
  await expect(rows(page).getByText("Estorno", { exact: true })).toBeVisible();

  const sync = await context.request.post(`${finance.url}/api/pluggy/sync`, { headers: { Origin: finance.url }, data: {} });
  expect(sync.status()).toBe(200);
  await page.reload();
  await expect(rows(page).getByText("Estorno", { exact: true })).toBeVisible();

  await undoLatest(page, finance.url);
  await page.goto(`${finance.url}/transactions?month=${month}&q=salario`);
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).getByText("Estorno", { exact: true })).toHaveCount(0);
});

test("edits, deletes and restores a transfer", async ({ page, context, finance }) => {
  await loginWithPin(context, finance.url);
  for (const name of ["Origem E2E", "Destino E2E"]) {
    const created = await context.request.post(`${finance.url}/api/accounts`, { headers: { Origin: finance.url }, data: { name, type: "checking", initialBalanceCents: 10000 } });
    expect(created.status()).toBe(201);
  }
  await page.goto(`${finance.url}/settings`);
  await page.getByRole("dialog").getByRole("button", { name: "Pular configuração", exact: true }).click();
  await page.goto(`${finance.url}/transactions?month=${month}&section=transfers`);
  await page.getByRole("button", { name: "Nova transferência" }).first().click();
  const create = dialog(page, "Transferência entre contas");
  await create.getByLabel("Valor (R$)").fill("80,00");
  await create.getByLabel("Descrição").fill("Reserva E2E");
  await create.getByRole("button", { name: "Criar transferência" }).click();
  await expect(create).toHaveCount(0);

  await page.getByRole("button", { name: "Editar transferência" }).click();
  const edit = dialog(page, "Editar transferência");
  await edit.getByLabel("Descrição").fill("Reserva editada");
  await edit.getByLabel("Valor (R$)").fill("0");
  await edit.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(page.getByText("Informe um valor maior que zero.")).toBeVisible();
  await expect(edit.getByLabel("Descrição")).toHaveValue("Reserva editada");
  await edit.getByLabel("Valor (R$)").fill("90,00");
  await edit.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(edit).toHaveCount(0);
  await expect(page.getByText("Reserva editada")).toBeVisible();
  await expect(page.getByText("R$ 90,00")).toBeVisible();

  await page.getByRole("button", { name: "Excluir transferência" }).click();
  await dialog(page, "Excluir transferência").getByRole("button", { name: "Excluir", exact: true }).click();
  await expect(page.getByText("Reserva editada")).toHaveCount(0);
  await undoLatest(page, finance.url);
  await page.goto(`${finance.url}/transactions?month=${month}&section=transfers`);
  await expect(page.getByText("Reserva editada")).toBeVisible();
});
