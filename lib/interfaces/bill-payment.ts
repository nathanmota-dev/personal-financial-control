export type BillPayment = { templateId: string; month: string; description: string };
/** `canUndo` is false when the payment is an entry already on its date, which is then edited like any other. */
export type BillPaymentResult = { canUndo: boolean };
export type BillPaymentControls = {
  isPending: boolean;
  /** Hidden at once, before the refreshed data stops sending it. */
  isPaid: (templateId: string, month: string) => boolean;
  pay: (bill: BillPayment) => void;
  undo: (bill: BillPayment) => void;
};
