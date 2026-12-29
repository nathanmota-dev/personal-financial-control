const labels: Record<string, string> = {
  get_financial_settings: "configurações financeiras",
  get_emergency_reserve: "reserva de emergência",
  get_reserve_history: "histórico de aportes e resgates",
  get_investment_overview: "total investido e distribuição",
  get_investment_history: "histórico de investimentos e índices",
  list_investment_positions: "posições da carteira",
  get_investment_asset: "detalhes do ativo",
  get_net_worth: "evolução do patrimônio",
  get_goals: "metas",
  get_goal: "detalhes da meta",
  get_dashboard: "painel mensal",
  get_account_balances: "saldos por conta",
  get_dashboard_forecast: "previsão e contas vencidas",
  get_housing: "moradia",
  get_recurring: "recorrências e pagamentos",
  list_transfers: "transferências",
  get_credit_card_limits: "limites dos cartões",
  get_credit_card_overview: "detalhes da fatura",
  get_predictability: "previsibilidade",
  get_projected_balance: "saldo projetado",
  get_report: "relatório mensal ou anual",
  calculate_net_salary: "salário líquido",
  calculate_pj_income: "renda PJ",
  calculate_compound_interest: "juros compostos",
  list_finance_references: "contas e categorias",
  list_transactions: "lançamentos",
  get_transaction: "lançamento",
  list_credit_card_charges: "compras no cartão",
  get_credit_card_charge: "compra no cartão",
  list_pending_categories: "lançamentos a classificar",
  get_spending_summary: "gastos",
  get_budget_overview: "orçamento",
  get_credit_card_invoices: "faturas",
  get_spending_capacity: "saldo e limite do mês",
};

export function chatToolLabel(toolName: string) {
  return labels[toolName] ?? "dados";
}

export const CHAT_SUGGESTIONS = [
  "Qual foi meu maior gasto do mês?",
  "Ainda posso gastar este mês?",
  "Quanto vem de fatura no cartão?",
] as const;
