import { getFinanceDatabase, type AppDb } from "@/lib/db";
import type { DashboardForecastData } from "@/lib/interfaces/dashboard-forecast";
import { getBalanceForecast } from "@/lib/server/balance-forecast";
import { readBankDataStatus } from "@/lib/server/bank-data-status";
import { normalizeCompetenceMonth } from "@/lib/server/finance";
import { readOverdueBills } from "@/lib/server/overdue-bills";
import { getFinanceToday } from "@/lib/server/runtime";

/** What the dashboard says about the money ahead. The month result stays in `getDashboardData`. */
export async function getDashboardForecast(month: string, database?: AppDb): Promise<DashboardForecastData> {
  const db = database ?? await getFinanceDatabase();
  const today = getFinanceToday();
  const [forecast, overdue, bankStatus] = await Promise.all([
    getBalanceForecast(normalizeCompetenceMonth(month), today, db),
    readOverdueBills(today, db),
    readBankDataStatus(today, db),
  ]);
  return { forecast, overdue, bankStatus };
}
