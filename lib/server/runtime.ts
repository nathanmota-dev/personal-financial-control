import { todayDate } from "@/lib/utils/finance-date";

export { todayDate as getFinanceToday };

export function getFinanceDefaultMonth() {
  return todayDate().slice(0, 7);
}
