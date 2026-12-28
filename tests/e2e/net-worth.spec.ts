import { test, expect } from "./helpers/fixture";

test("net worth shows accounts plus investments minus invoices, month by month", async ({ page }) => {
  await page.goto("/dashboard?month=2026-07");
  await page.getByRole("navigation", { name: "Navegação principal" }).getByRole("link", { name: "Patrimônio líquido", exact: true }).click();
  await expect(page).toHaveURL(/\/net-worth$/);
  await expect(page.getByRole("region", { name: "Patrimônio líquido" })).toContainText(/R\$\s*\d/);
  const months = page.getByRole("region", { name: "Detalhe por mês" }).getByRole("listitem");
  const cents = (text: string) => Number(text.replace(/[^\d]/g, ""));
  const [accounts, investments, invoices] = await months.first().locator("dd").allInnerTexts();
  const total = await months.first().getByText(/R\$/).filter({ hasNotText: /[−+]/ }).last().innerText();
  expect(cents(total)).toBe(cents(accounts) + cents(investments) - cents(invoices));
  // The sample data has entries before the first investment record.
  await expect(months.last()).toContainText("Sem dados de investimento");
  await expect(months.last()).toContainText("Sem total");
  await expect(page.getByRole("region", { name: "Patrimônio mês a mês" }).locator(".recharts-surface").first()).toBeVisible();
});

test("net worth fits a phone and hides its values", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/net-worth");
  await expect(page.getByRole("region", { name: "Detalhe por mês" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Ocultar valores", exact: true }).click();
  await expect(page.locator("main")).not.toContainText(/R\$\s*\d|object Object/);
});
