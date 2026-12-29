import { resolveOpenInvoiceMonth } from "@/lib/dashboard-cards";
import type { DemoFixture } from "@/lib/demo/contracts";
import { accounts } from "./accounts";
import { accountIds } from "./support";

const limits: Readonly<Record<string, number>> = {
  [accountIds.credit]: 1000000,
  [accountIds.santanderCredit]: 500000,
  [accountIds.itauCredit]: 300000,
};

export function buildDemoCardLimits(
  today: string,
  charges: DemoFixture["creditCardCharges"],
  installments: DemoFixture["creditCardInstallments"],
): DemoFixture["creditCardLimits"] {
  const collectedAt = new Date(`${today}T09:00:00.000Z`);
  return accounts.flatMap((account) => {
    const limitCents = limits[account.id];
    if (!limitCents || !account.creditDueDay) return [];
    const openMonth = resolveOpenInvoiceMonth(today, account.creditDueDay);
    const chargeIds = new Set(charges.filter((charge) => charge.accountId === account.id).map((charge) => charge.id));
    const usedCents = installments
      .filter((row) => row.invoiceMonth >= openMonth && chargeIds.has(row.chargeId))
      .reduce((total, row) => total + row.amountCents, 0);
    return [{ accountId: account.id, limitCents, availableCents: limitCents - usedCents, collectedAt }];
  });
}
