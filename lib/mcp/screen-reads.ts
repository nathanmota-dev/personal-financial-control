import { z } from "zod";
import { calculateCompoundInterest } from "@/lib/compound-interest";
import { isValidMonth } from "@/lib/finance-ui";
import type { RegisterMcpInsightToolsContext } from "@/lib/interfaces/stages/register-mcp-insight-tools";
import { readAnnotations } from "@/lib/mcp/tool-support";
import { calculateNetSalary } from "@/lib/net-salary";
import { calculatePjIncome } from "@/lib/pj-income";
import { projectedBalancePeriods } from "@/lib/projected-balance";
import { parseReportPeriod } from "@/lib/report-periods";
import { listAccounts } from "@/lib/server/accounts";
import { readAccountBankInfo } from "@/lib/server/balances/settings";
import { listCategories } from "@/lib/server/categories";
import { getCreditCardLimits, getCreditCardOverview } from "@/lib/server/credit-card";
import { getDashboardData, getMonthlyDashboard } from "@/lib/server/dashboard";
import { getDashboardForecast } from "@/lib/server/dashboard-forecast";
import { invariant } from "@/lib/server/errors";
import { getGoalDetails, getGoalsDashboard } from "@/lib/server/goals";
import { getHousingViewData } from "@/lib/server/housing";
import {
  getEmergencyReserveComposition, getInvestmentAssetDetails, getInvestmentHistory,
  getInvestmentOverview, listLongTermInvestmentPositions,
} from "@/lib/server/investment-operations";
import { getInvestmentContributionHistory, getInvestmentProjection, listReserveDestinations } from "@/lib/server/investments";
import { getNetWorthHistory } from "@/lib/server/net-worth";
import { getPredictability } from "@/lib/server/predictability";
import { getProjectedBalance, parseProjectedBalanceSearchParams } from "@/lib/server/projected-balance";
import { listRecurringOccurrences, listRecurringTemplates } from "@/lib/server/recurring";
import { getReport } from "@/lib/server/reports";
import { getFinanceDefaultMonth, getFinanceToday } from "@/lib/server/runtime";
import { listTransfers } from "@/lib/server/transfers";

const month = z.string().refine(isValidMonth, "Use YYYY-MM.");
const monthly = z.object({ competenceMonth: month.optional() });
const empty = z.object({});
const id = z.string().uuid();
const amount = z.number().int().nonnegative();
const projection = z.object({
  period: z.enum(projectedBalancePeriods).optional(),
  startDate: z.iso.date().optional(),
  endDate: z.iso.date().optional().describe("Required for custom periods, up to 366 days."),
  accountId: z.array(id).optional(),
  creditAccountId: z.array(id).optional(),
  minimumReserveCents: amount.optional(),
  includeCreditCard: z.boolean().optional(),
  includeInvestments: z.boolean().optional(),
  includeSavings: z.boolean().optional(),
  includeTransfers: z.boolean().optional(),
});

function projectionRequest(input: z.infer<typeof projection>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) {
    for (const item of Array.isArray(value) ? value : [value]) params.append(key, String(item));
  }
  return parseProjectedBalanceSearchParams(params);
}

async function financialSettings(db: RegisterMcpInsightToolsContext["database"]) {
  const [accounts, categories, bankInfo] = await Promise.all([
    listAccounts({ includeArchived: true }, db),
    listCategories({ includeArchived: true }, db),
    readAccountBankInfo(db),
  ]);
  return {
    accounts: accounts.map(({ id, name, type, isArchived, creditClosingDay, creditDueDay }) => ({
      id, name, type, isArchived, creditClosingDay, creditDueDay, bank: bankInfo[id] ?? null,
    })),
    categories: categories.map(({ id, name, group, description, isArchived }) => ({ id, name, group, description, isArchived })),
  };
}

export function registerScreenReads({ server, handler, database: db }: RegisterMcpInsightToolsContext) {
  function read<S extends z.ZodRawShape>(
    name: string, description: string, inputSchema: z.ZodObject<S>,
    query: (input: z.output<z.ZodObject<S>>) => Promise<unknown>,
  ) {
    server.registerTool<never, z.ZodObject<S>>(name, { description, inputSchema, annotations: { ...readAnnotations, openWorldHint: name === "get_investment_history" } }, handler(query));
  }

  read("get_financial_settings", "Accounts, card dates, bank link status and categories, including archived records.", empty, () => financialSettings(db));
  read("get_emergency_reserve", "Emergency reserve balance in projection.currentBalanceCents (null projection means unconfigured), planned savings, composition and bank destinations.", empty, async () => {
    const projection = await getInvestmentProjection(db);
    return projection?.source === "bank"
      ? { projection, destinations: await listReserveDestinations(db) }
      : { projection, composition: await getEmergencyReserveComposition(db) };
  });
  read("get_reserve_history", "Reserve contributions and withdrawals over time.", empty, () => getInvestmentContributionHistory(db));
  read("get_investment_overview", "How much is invested? portfolioCents excludes the reserve. totalCents includes reserve.amountCents once. Also returns distribution, known cost and result.", empty, () => getInvestmentOverview(db));
  read("get_investment_history", "Monthly investment history and market benchmarks for all positions.", empty, () => getInvestmentHistory(db));
  read("list_investment_positions", "Portfolio positions with asset IDs, values and participation. Use get_investment_overview for totals.", empty, () => listLongTermInvestmentPositions(db));
  read("get_investment_asset", "One asset's operations, saved quotes, fixed-income terms and snapshots.", z.object({ assetId: id }), ({ assetId }) => getInvestmentAssetDetails(assetId, db));
  read("get_net_worth", "Net worth history including money accounts, investments and card debt.", empty, () => getNetWorthHistory(db));
  read("get_goals", "Financial goals, progress and available funds.", empty, () => getGoalsDashboard(db));
  read("get_goal", "Goal details and allocations by goal ID from get_goals.", z.object({ goalId: id }), ({ goalId }) => getGoalDetails(goalId, db));
  read("get_dashboard", "Monthly dashboard, spending trends, bills, cards and comparisons.", monthly,
    ({ competenceMonth }) => getDashboardData(competenceMonth ?? getFinanceDefaultMonth(), db));
  read("get_account_balances", "Balances by account for a month, as shown on the dashboard.", monthly,
    async ({ competenceMonth }) => (await getMonthlyDashboard(competenceMonth ?? getFinanceDefaultMonth(), db)).accountBalances);
  read("get_dashboard_forecast", "Month-end forecast, overdue bills and bank data freshness.", monthly,
    ({ competenceMonth }) => getDashboardForecast(competenceMonth ?? getFinanceDefaultMonth(), db));
  read("get_housing", "Housing costs and monthly breakdown.", monthly,
    ({ competenceMonth }) => getHousingViewData(competenceMonth ?? getFinanceDefaultMonth(), db));
  read("get_recurring", "Recurring templates, occurrences and payment status for a month.", monthly, async ({ competenceMonth }) => ({
    templates: await listRecurringTemplates(db),
    occurrences: await listRecurringOccurrences(competenceMonth ?? getFinanceDefaultMonth(), db),
  }));
  read("list_transfers", "Transfers in a month, optionally filtered by either account.", monthly.extend({ accountId: id.optional() }),
    ({ competenceMonth, accountId }) => listTransfers({ competenceMonth: competenceMonth ?? getFinanceDefaultMonth(), accountId }, db));
  read("get_credit_card_limits", "Current credit limits and availability by card.", empty, () => getCreditCardLimits(getFinanceToday(), db));
  read("get_credit_card_overview", "Detailed card invoice including installments.", z.object({ invoiceMonth: month, accountId: id.optional() }),
    ({ invoiceMonth, accountId }) => getCreditCardOverview(invoiceMonth, db, { accountId }));
  read("get_predictability", "Predictability of spending for the current or selected income cycle.", z.object({ month: month.optional() }),
    ({ month }) => getPredictability({ today: getFinanceToday(), month }, db));
  read("get_projected_balance", "Daily projected cash flow and commitments. Defaults to next income. Use custom for a date range.", projection,
    (input) => getProjectedBalance(projectionRequest(input), db));
  read("get_report", "Monthly (YYYY-MM) or annual (YYYY) financial report with comparisons.", z.object({ period: z.string() }), ({ period }) => {
    const selection = parseReportPeriod({ mode: period.length === 4 ? "annual" : "monthly", period }, getFinanceDefaultMonth());
    invariant(selection, "INVALID_PERIOD", "Use YYYY-MM or YYYY.");
    return getReport(selection, db);
  });

  read("calculate_net_salary", "Simulate monthly net salary using the app calculator.", z.object({
    grossCents: amount, dependents: amount, discountsCents: amount, benefitsCents: amount,
    familyDependents: amount.optional(), overtimeHours: z.number().nonnegative().optional(),
  }), async (input) => calculateNetSalary(input));
  read("calculate_pj_income", "Simulate monthly PJ income using the app calculator.", z.object({
    revenueCents: amount, regime: z.enum(["mei", "simples", "presumido"]),
    activity: z.enum(["commerce", "services", "mixed", "other"]), annex: z.int().min(1).max(5),
    manualRate: z.number().min(0).max(100).optional(), proLaboreCents: amount.optional(), dependents: amount,
  }), async (input) => calculatePjIncome(input));
  read("calculate_compound_interest", "Simulate compound interest. Enter rates as percentages.", z.object({
    initialAmountCents: amount, monthlyContributionCents: amount, interestRate: z.number().min(0).max(100),
    interestRatePeriod: z.enum(["monthly", "annual"]), investmentPeriod: z.int().min(1).max(600),
    investmentPeriodUnit: z.enum(["months", "years"]),
  }), async (input) => {
    invariant(input.investmentPeriodUnit !== "years" || input.investmentPeriod <= 50, "INVALID_PERIOD", "Maximum 50 years.");
    invariant(input.initialAmountCents || input.monthlyContributionCents, "INVALID_AMOUNT", "Enter a positive initial amount or contribution.");
    return calculateCompoundInterest(input);
  });
}
