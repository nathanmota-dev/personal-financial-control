import { test, expect } from "./helpers/fixture";
import { saveDialog } from "./helpers/forms";

test("the reserve and the investments start out of the projection and match the dashboard", async ({ page }) => {
  await page.goto("/projected-balance?period=custom&startDate=2026-07-16&endDate=2026-07-31");
  const switches = ["Reserva", "Investimentos"].map((name) => page.getByRole("switch", { name, exact: true }));
  for (const toggle of switches) await expect(toggle).not.toBeChecked();
  const current = page.getByText("Saldo atual", { exact: true }).locator("xpath=ancestor::div[1]");
  await expect(current).toContainText(/R\$\s*\d/);
  const withoutReserve = (await current.innerText()).match(/R\$\s*[\d.,]+/)![0];
  await switches[0].click();
  await expect(page).toHaveURL(/includeSavings=true/);
  await expect(current).not.toContainText(withoutReserve);
  await page.goto("/dashboard?month=2026-07");
  await expect(page.getByRole("region", { name: "Saldo previsto" })).toContainText(withoutReserve);
});

test("projection periods, table, daily detail and isolated purchase simulations", async ({
  page,
  request,
}) => {
  await page.goto(
    "/projected-balance?period=next_30_days&startDate=2026-07-16",
  );
  await expect(
    page.getByRole("heading", { name: "Saldo projetado", exact: true }),
  ).toBeVisible();
  const before = (await (await request.get("/api/transactions")).json())
    .transactions.length;
  const projectionDay = page.getByRole("button", { name: /^16\/07\/2026\./ });
  // Values render hidden until the privacy preference hydrates; reading the label earlier makes the final comparison race.
  await expect(projectionDay).not.toHaveAttribute("aria-label", /Valor oculto/);
  const originalDayLabel = await projectionDay.getAttribute("aria-label");
  await page
    .getByRole("button", { name: "Simular compra", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Simular compra",
    exact: true,
  });
  await dialog
    .getByRole("textbox", { name: "Descrição", exact: true })
    .fill("Notebook simulado E2E");
  await dialog
    .getByRole("textbox", { name: "Valor", exact: true })
    .fill("100,00");
  await saveDialog(dialog, "Aplicar à projeção");
  await expect(dialog).not.toBeVisible();
  await expect(projectionDay).not.toHaveAttribute("aria-label", originalDayLabel!);
  await page.getByRole("tab", { name: "Tabela" }).click();
  await expect(page.getByRole("table").getByRole("button")).toHaveCount(30);
  await page.getByRole("tab", { name: "Calendário" }).click();
  await projectionDay.click();
  await expect(page.getByRole("dialog")).toContainText("Notebook simulado E2E");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Remover simulação Notebook simulado E2E" })
    .click();
  await expect(page.getByRole("dialog")).not.toContainText("Notebook simulado E2E");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Fechar|Close/ })
    .click();
  await expect(projectionDay).toHaveAttribute("aria-label", originalDayLabel!);
  expect(
    (await (await request.get("/api/transactions")).json()).transactions,
  ).toHaveLength(before);
});
