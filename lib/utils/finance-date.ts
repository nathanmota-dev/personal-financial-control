export const FINANCE_TIME_ZONE = "America/Sao_Paulo";

const financeDayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: FINANCE_TIME_ZONE });

/** Calendar day (YYYY-MM-DD) of an instant in Brazil, whatever the time zone of the server or browser. */
export function financeDayOf(date: Date) {
  return financeDayFormat.format(date);
}

export function todayDate() {
  return financeDayOf(new Date());
}

/** Today in Brazil as a local midnight, for calendar components that read local date parts. */
export function todayCalendarDate() {
  const [year, month, day] = todayDate().split("-").map(Number);
  return new Date(year, month - 1, day);
}
