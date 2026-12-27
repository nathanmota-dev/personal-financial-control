import { screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, expect, it, vi } from "vitest";

import { PluggyDailySync } from "@/components/finance/open-finance/pluggy-daily-sync";
import type { PluggySyncFailure, PluggySyncSummary } from "@/lib/interfaces/pluggy";
import { renderUI } from "../../helpers";
import { navigation } from "../../setup";

const TITLE = "A sincronização automática com os bancos ficou incompleta.";
const HINT = "Veja os detalhes em Configurações.";
const itemFailure = (label: string, overrides: Partial<PluggySyncFailure> = {}): PluggySyncFailure =>
  ({ scope: "item", step: "item-status", targetId: `id-${label}`, label, code: "PLUGGY_UNAVAILABLE", message: "erro interno do provedor", ...overrides });
const accountFailure = (label: string, itemLabel?: string) => itemFailure(label, { scope: "account", step: "account-check", itemLabel });
const summaryOf = (failures: PluggySyncFailure[]): PluggySyncSummary =>
  ({ dryRun: false, items: { total: 3, failed: 1 }, accounts: { total: 3, failed: 0, skipped: 1 }, counts: {}, failures, attention: [] });

function renderPartial(summary: PluggySyncSummary | null, respond = Promise.resolve()) {
  vi.stubGlobal("fetch", vi.fn(async () => {
    await respond;
    return new Response(JSON.stringify({ ok: true, ran: true, run: { status: "partial", summary } }), { status: 200 });
  }));
  return renderUI(<PluggyDailySync demoMode={false} />);
}

/** Text of the whole toast, below its title. */
async function warningDetails() {
  const item = (await screen.findByText(TITLE)).closest("[data-sonner-toast]");
  expect(item).toHaveAttribute("data-type", "warning");
  return item?.textContent?.replace(TITLE, "");
}

afterEach(() => { vi.unstubAllGlobals(); });

it("names the bank that was not updated and still refreshes the page", async () => {
  renderPartial(summaryOf([itemFailure("Banco Azul")]));
  expect(await warningDetails()).toBe(`Sem atualização completa: Banco Azul${HINT}`);
  expect(screen.getByText("Banco Azul")).toHaveAttribute("data-user-content");
  expect(navigation.refresh).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("Bancos sincronizados.")).not.toBeInTheDocument();
});

it("names each bank once, using the connection of a failed account", async () => {
  renderPartial(summaryOf([itemFailure(" Banco Azul "), accountFailure("Cartão final 0099", "Banco Verde"), accountFailure("Conta corrente", "Banco Verde")]));
  expect(await warningDetails()).toBe(`Sem atualização completa: Banco Azul, Banco Verde${HINT}`);
});

it("mentions other connections when only some failures have a bank name", async () => {
  renderPartial(summaryOf([itemFailure("Banco Azul"), itemFailure("  "), accountFailure("Conta corrente")]));
  expect(await warningDetails()).toBe(`Sem atualização completa: Banco Azul e outras conexões${HINT}`);
});

it("lets a long name without spaces wrap inside the warning", async () => {
  const name = "BancoComNomeMuitoLongo".repeat(3).slice(0, 60);
  renderPartial(summaryOf([itemFailure(name)]));
  // `break-words` is not enough: it keeps the toast's minimum width as wide as the name.
  expect((await screen.findByText(name)).parentElement).toHaveClass("wrap-anywhere");
});

it.each([
  ["no failure has a bank name", summaryOf([itemFailure("", { label: undefined }), accountFailure("Conta corrente")])],
  ["the failure list is empty", summaryOf([])],
  ["the summary is missing", null],
])("warns without names when %s", async (_case, summary) => {
  renderPartial(summary);
  expect(await warningDetails()).toBe(HINT);
  expect(navigation.refresh).toHaveBeenCalledTimes(1);
});

it("removes the bank names when the session leaves the finance pages", async () => {
  const dismiss = vi.spyOn(toast, "dismiss");
  const view = renderPartial(summaryOf([itemFailure("Banco Azul")]));
  await screen.findByText(TITLE);
  view.rerender(<h1>Desbloquear</h1>);
  expect(dismiss).toHaveBeenCalledWith("pluggy-partial-sync");
  await waitFor(() => expect(screen.queryByText("Banco Azul")).not.toBeInTheDocument());
});

it("does not name banks when the session was left before the sync finished", async () => {
  let finish = () => {};
  const view = renderPartial(summaryOf([itemFailure("Banco Azul")]), new Promise<void>((resolve) => { finish = resolve; }));
  view.rerender(<h1>Desbloquear</h1>);
  finish();
  await waitFor(() => expect(navigation.refresh).toHaveBeenCalled());
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
});
