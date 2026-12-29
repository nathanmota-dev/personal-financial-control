/** The first installments take the leftover cents, so the parts add up exactly to the total. A refund mirrors a purchase of the same amount. */
export function splitInstallmentAmounts(totalAmountCents: number, installmentCount: number) {
  const remainderCents = totalAmountCents % installmentCount;
  const baseAmountCents = (totalAmountCents - remainderCents) / installmentCount;
  const extraCent = Math.sign(totalAmountCents);

  return Array.from({ length: installmentCount }, (_, index) =>
    baseAmountCents + (index < Math.abs(remainderCents) ? extraCent : 0)
  );
}
