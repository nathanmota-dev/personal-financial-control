import type { DemoFixture } from "@/lib/demo/contracts";
import { splitInstallmentAmounts } from "@/lib/credit-card-installments";
import { addMonthsToMonth } from "@/lib/utils/finance-month";
import { id } from "./support";

export function buildDemoInstallments(charges: DemoFixture["creditCardCharges"]): DemoFixture["creditCardInstallments"] {
  return charges.flatMap((charge, chargeIndex) =>
    splitInstallmentAmounts(charge.totalAmountCents, charge.installmentCount).map((amountCents, index) => ({
      id: id("f0000000-0000-4000-8000", chargeIndex * 100 + index + 1),
      chargeId: charge.id,
      installmentNumber: index + 1,
      amountCents,
      invoiceMonth: addMonthsToMonth(charge.firstInvoiceMonth, index),
    }))
  );
}
