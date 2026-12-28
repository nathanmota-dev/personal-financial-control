export type OverdueBill = {
  templateId: string;
  /** Competence month of the unpaid occurrence. */
  month: string;
  description: string;
  amountCents: number;
  dueDate: string;
};

export type OverdueInvoice = { id: string; accountName: string; invoiceMonth: string; dueDate: string; amountCents: number };

/** Due before today and without a recognised payment. They are a warning and never leave the forecast on their own. */
export type OverdueBillsData = { bills: OverdueBill[]; invoices: OverdueInvoice[] };

export type OverdueBillsNoticeProps = { data: OverdueBillsData };
export type OverdueBillRowProps = { bill: OverdueBill; disabled: boolean; onPay: (bill: OverdueBill) => void };
