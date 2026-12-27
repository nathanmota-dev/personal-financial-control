const DATE_FORMAT = /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/;

export function hasDateFormat(value: string) {
  return DATE_FORMAT.test(value);
}

/** True for a YYYY-MM-DD day that exists. `Date` rolls 2026-02-31 over to March, so the value must survive the round trip. */
export function isCalendarDate(value: string) {
  if (!hasDateFormat(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
