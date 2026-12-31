export const accountTypes = [
  "checking",
  "savings",
  "cash",
  "credit",
  "investment",
] as const;

export const categoryGroups = [
  "income",
  "fixed_expense",
  "variable_expense",
  "investment",
] as const;

export const transactionTypes = [
  "income",
  "expense",
  "investment_contribution",
  "investment_withdrawal",
] as const;

export const recurringTransactionTypes = [
  "income",
  "expense",
  "investment_contribution",
] as const;

export const transactionStatuses = [
  "pending",
  "posted",
  "cancelled",
] as const;

export const creditCardBillStatuses = ["open", "paid"] as const;

export const creditCardBillPaymentKinds = [
  "pre_statement",
  "settlement",
  "unlinked",
] as const;

export const creditCardChargeKinds = ["purchase", "adjustment"] as const;

export const recurringStatuses = ["active", "paused", "ended"] as const;

/** `dismissed` keeps an automatic link the user undid, so the matcher does not link the same pair again. */
export const recurringOccurrenceLinkKinds = ["auto", "manual", "dismissed"] as const;

export const goalCategories = [
  "housing",
  "vehicle",
  "electronics",
  "travel",
  "education",
  "emergency",
  "other",
] as const;

export const goalStatuses = ["active", "paused", "completed", "archived"] as const;

export const allocationTypes = [
  "initial_allocation",
  "manual_allocation",
  "manual_release",
  "contribution",
  "correction",
] as const;

export const investmentReductionEventTypes = ["withdrawal", "reconciliation"] as const;

export const investmentReductionSourceTypes = [
  "allocation",
  "holding_free",
  "not_registered",
] as const;

export const investmentReductionStatuses = ["active", "reversed"] as const;

/** Where a bank-tracked withdrawal left from: the reserve, the portfolio, or still waiting for the user. */
export const investmentWithdrawalOrigins = ["reserve", "portfolio", "pending"] as const;

export const transactionFundingLinkTypes = ["investment_funded_expense"] as const;

export const investmentAssetClasses = [
  "fixed_income",
  "equities",
  "funds",
  "real_estate",
  "crypto",
  "cash",
  "other",
] as const;

export const investmentInstrumentTypes = [
  "treasury",
  "cdb",
  "lci_lca",
  "debenture",
  "stock",
  "etf",
  "investment_fund",
  "real_estate_fund",
  "crypto_asset",
  "cash",
  "other",
] as const;

export const investmentValuationModes = [
  "market_quote",
  "manual_balance",
  "contract_estimate",
] as const;

export const investmentPurposeKinds = ["general", "emergency_reserve"] as const;

export const investmentOperationTypes = [
  "buy",
  "sell",
  "application",
  "redemption",
  "correction",
] as const;

export const fixedIncomeSubtypes = [
  "treasury",
  "cdb",
  "lci_lca",
  "debenture",
  "other",
] as const;

export const fixedIncomeIndexers = ["pre", "cdi", "ipca", "selic", "other"] as const;

export const investmentQuoteProviders = ["manual", "brapi"] as const;

export const investmentMarketStates = ["regular", "closed", "delayed", "unknown"] as const;

export const investmentValuationSources = ["market_quote", "manual_balance"] as const;
export const pluggyAccountKinds = ["bank", "credit"] as const;
export const pluggySyncRunStatuses = ["running", "success", "partial", "failed"] as const;
export const pluggyLedgerOutcomes = ["created", "matched", "skipped", "review", "pending_card_payment", "pending_card_charge", "cancelled"] as const;

export const pluggyCategoryRuleDirections = ["income", "expense"] as const;
/** `exact` compares the whole bank description, `contains` only a part of it. */
export const categoryRuleMatchTypes = ["exact", "contains"] as const;
export const bankDirections = ["DEBIT", "CREDIT"] as const;

export const changeHistoryEntities = ["transaction", "transfer", "credit_card_charge"] as const;
export const changeHistoryActions = ["create", "update", "delete"] as const;
/** Where a change came from. `system` is a script or job that declared no origin. */
export const changeHistoryOrigins = ["screen", "mcp", "pluggy", "import", "recurring", "system"] as const;
