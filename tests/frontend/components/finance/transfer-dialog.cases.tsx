import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { toast } from "sonner";
import { describe, expect, it, vi } from "vitest";
import { createTransferAction } from "@/app/actions/finance";
import { TransferDialog } from "@/components/finance/transaction-actions";
import fixtures from "../../fixtures/finance.json";
import { renderUI } from "../../helpers";
import { navigation } from "../../setup";

const accounts = fixtures.accounts.filter((account) => account.type !== "credit");

async function submitTransfer() {
  const { user } = renderUI(<TransferDialog accounts={accounts as never} month="2026-07" />);
  await user.click(screen.getByRole("button", { name: "Nova transferência" }));
  const dialog = screen.getByRole("dialog", { name: "Transferência entre contas" });
  fireEvent.change(within(dialog).getByLabelText("Valor (R$)"), { target: { value: "1234" } });
  await user.type(within(dialog).getByLabelText("Descrição"), "Reserva teste");
  await user.click(within(dialog).getByRole("button", { name: "Criar transferência" }));
}

describe("transfer dialog", () => {
  it("shows why the server rejected the transfer and stays open", async () => {
    vi.mocked(createTransferAction).mockResolvedValueOnce({ ok: false, error: { code: "INVALID_DATE", message: "Date must be a valid calendar date." } });
    const showError = vi.spyOn(toast, "error");
    await submitTransfer();
    await waitFor(() => expect(showError).toHaveBeenCalledWith("Date must be a valid calendar date."));
    expect(screen.getByRole("dialog", { name: "Transferência entre contas" })).toBeInTheDocument();
    expect(navigation.refresh).not.toHaveBeenCalled();
  });

  it("closes and refreshes after a saved transfer", async () => {
    vi.mocked(createTransferAction).mockResolvedValueOnce({ ok: true, data: {} as never });
    await submitTransfer();
    await waitFor(() => expect(navigation.refresh).toHaveBeenCalledOnce());
    expect(createTransferAction).toHaveBeenCalledWith(expect.objectContaining({ amountCents: 1234, transferDate: "2026-07-01", competenceMonth: "2026-07", description: "Reserva teste" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
