import { DEMO_REFERENCE_DATE } from "@/lib/demo/constants";
import { getServerEnv } from "@/lib/env";
import { todayDate } from "@/lib/utils/finance-date";

export function getFinanceToday() {
  return getServerEnv().DEMO_MODE
    ? DEMO_REFERENCE_DATE
    : todayDate();
}

export function getFinanceDefaultMonth() {
  return getFinanceToday().slice(0, 7);
}
