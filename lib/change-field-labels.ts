import { transactionStatusLabels, transactionTypeLabels } from "@/lib/finance-ui";
import type { ChangeAction, ChangeEntity, ChangeFieldKind, ChangeOrigin, UndoRefusal } from "@/lib/interfaces/change-history";

type FieldInfo = { label: string; kind: ChangeFieldKind; isReference?: boolean };

/** One entry per tracked field. A reference is stored as an id and shown by its current name. */
export const changeFieldInfo = {
  type: { label: "Tipo", kind: "choice" },
  kind: { label: "Tipo", kind: "choice" },
  status: { label: "Status", kind: "choice" },
  amountCents: { label: "Valor", kind: "money" },
  totalAmountCents: { label: "Valor total", kind: "money" },
  installmentCount: { label: "Parcelas", kind: "count" },
  transactionDate: { label: "Data", kind: "date" },
  transferDate: { label: "Data", kind: "date" },
  purchaseDate: { label: "Data da compra", kind: "date" },
  competenceMonth: { label: "Competência", kind: "month" },
  firstInvoiceMonth: { label: "Primeira fatura", kind: "month" },
  description: { label: "Descrição", kind: "text" },
  notes: { label: "Observações", kind: "text" },
  accountId: { label: "Conta", kind: "text", isReference: true },
  fromAccountId: { label: "Conta de origem", kind: "text", isReference: true },
  toAccountId: { label: "Conta de destino", kind: "text", isReference: true },
  categoryId: { label: "Categoria", kind: "text", isReference: true },
  refundCategoryId: { label: "Estorno de", kind: "text", isReference: true },
} as const satisfies Record<string, FieldInfo>;

export function changeFieldInfoOf(field: string): FieldInfo {
  return changeFieldInfo[field as keyof typeof changeFieldInfo];
}

const choices: Record<string, Record<string, string>> = {
  type: transactionTypeLabels,
  status: transactionStatusLabels,
  kind: { purchase: "Compra no cartão", adjustment: "Ajuste" },
};

export function choiceLabel(field: string, value: string) {
  return choices[field]?.[value] ?? value;
}

/** Shown when a change points at an account or category that no longer exists. */
export const DELETED_REFERENCE = "Excluída";

export const undoRefusalLabels: Record<NonNullable<UndoRefusal>, string> = {
  card: "Compras no cartão são só para consulta.",
  undone: "Já foi desfeita.",
  investment: "Investimentos não são desfeitos aqui.",
  linked: "Está ligada a uma fatura ou a um resgate.",
  changed: "O registro mudou depois.",
};

export const changeEntityLabels: Record<ChangeEntity, string> = { transaction: "Lançamento", transfer: "Transferência", credit_card_charge: "Compra no cartão" };
export const changeActionLabels: Record<ChangeAction, string> = { create: "Criação", update: "Edição", delete: "Exclusão" };
export const changeOriginLabels: Record<ChangeOrigin, string> = {
  screen: "Tela", mcp: "MCP", pluggy: "Pluggy", import: "Importação JSON", recurring: "Recorrência", system: "Sistema",
};
