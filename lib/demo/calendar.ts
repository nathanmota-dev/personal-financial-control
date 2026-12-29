import { addMonthsToMonth, buildDateInMonth, monthToIndex } from "@/lib/utils/finance-month";
import { DEMO_REFERENCE_MONTH } from "./constants";

/** Move the complete sample timeline, keeping each date in its intended month. */
export function createDemoCalendar(currentMonth: string) {
  const offset = monthToIndex(currentMonth) - monthToIndex(DEMO_REFERENCE_MONTH);
  const month = (value: string) => addMonthsToMonth(value, offset);
  const date = (value: string) => buildDateInMonth(month(value.slice(0, 7)), Number(value.slice(8, 10)));
  return { month, date };
}
