import { FINANCE_TIME_ZONE } from "@/lib/utils/finance-date";

const dayFormat = new Intl.DateTimeFormat("pt-BR", { timeZone: FINANCE_TIME_ZONE, day: "2-digit", month: "2-digit", year: "numeric" });
const timeFormat = new Intl.DateTimeFormat("pt-BR", { timeZone: FINANCE_TIME_ZONE, hour: "2-digit", minute: "2-digit" });

/** When a bank reported something, in Brazil's time: "27/12/2026, 09:10". */
export function formatReadingDate(value: string) {
  const date = new Date(value);
  return `${dayFormat.format(date)}, ${timeFormat.format(date)}`;
}
