import type {
  RecurringAutoLink,
  RecurringAutoLinkInput,
  RecurringMatchCandidate,
  RecurringMatchTemplate,
  RecurringMatchTolerance,
} from "@/lib/interfaces/recurring-occurrences";
import { addMonthsToMonth, buildDateInMonth } from "@/lib/utils/finance-month";

/** By default an automatic link needs the amount within 10% of the rule and the date within 7 days of its due date. */
export const DEFAULT_MATCH_AMOUNT_PERCENT = 10;
export const DEFAULT_MATCH_DAY_WINDOW = 7;
/** Beyond half a month the payment of one month would also fit the next one. */
export const MAX_MATCH_DAY_WINDOW = 15;
export const MAX_MATCH_AMOUNT_PERCENT = 100;

const DAY_MS = 86_400_000;

function dayDistance(left: string, right: string) {
  return Math.abs(Date.parse(`${left}T12:00:00Z`) - Date.parse(`${right}T12:00:00Z`)) / DAY_MS;
}

function shiftDate(date: string, days: number) {
  return new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Tolerance of a rule: its own, or the default for what it does not set. */
export function matchTolerance(template: RecurringMatchTolerance) {
  return {
    amountPercent: template.matchAmountPercent ?? DEFAULT_MATCH_AMOUNT_PERCENT,
    dayWindow: template.matchDayWindow ?? DEFAULT_MATCH_DAY_WINDOW,
  };
}

function readLimit(value: FormDataEntryValue | null, max: number) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const limit = Number(text);
  return Number.isInteger(limit) && limit >= 0 && limit <= max ? limit : undefined;
}

/** Tolerance typed in the form, null for a blank field (the default) and undefined when a value is out of range. */
export function readMatchTolerance(formData: FormData): Required<RecurringMatchTolerance> | undefined {
  const matchAmountPercent = readLimit(formData.get("matchAmountPercent"), MAX_MATCH_AMOUNT_PERCENT);
  const matchDayWindow = readLimit(formData.get("matchDayWindow"), MAX_MATCH_DAY_WINDOW);
  return matchAmountPercent === undefined || matchDayWindow === undefined ? undefined : { matchAmountPercent, matchDayWindow };
}

/** Dates whose entries may pay the rules of `month`: the whole month plus their widest window, never less than the default. */
export function recurringCandidateWindow(month: string, templates: RecurringMatchTolerance[] = []) {
  const dayWindow = Math.max(DEFAULT_MATCH_DAY_WINDOW, ...templates.map((template) => matchTolerance(template).dayWindow));
  const lastDay = shiftDate(`${addMonthsToMonth(month, 1)}-01`, -1);
  return { start: shiftDate(`${month}-01`, -dayWindow), end: shiftDate(lastDay, dayWindow) };
}

/** A card purchase pays an expense; every other entry must have the rule's own type. */
export function isCompatibleCandidate(template: Pick<RecurringMatchTemplate, "type">, candidate: Pick<RecurringMatchCandidate, "kind" | "type">) {
  return candidate.kind === "card" ? template.type === "expense" : candidate.type === template.type;
}

function amountGap(template: RecurringMatchTemplate, candidate: RecurringMatchCandidate) {
  return Math.abs(candidate.amountCents - template.amountCents) / Math.max(template.amountCents, 1);
}

export function isStrongMatch(template: RecurringMatchTemplate, candidate: RecurringMatchCandidate, month: string) {
  const { amountPercent, dayWindow } = matchTolerance(template);
  return (
    isCompatibleCandidate(template, candidate) &&
    candidate.categoryId === template.categoryId &&
    amountGap(template, candidate) <= amountPercent / 100 &&
    dayDistance(candidate.date, buildDateInMonth(month, template.dayOfMonth)) <= dayWindow
  );
}

/** Higher is closer: the category weighs most, then the amount, then the distance to the due date. */
export function scoreCandidate(template: RecurringMatchTemplate, candidate: RecurringMatchCandidate, month: string) {
  const category = candidate.categoryId === template.categoryId ? 3 : 0;
  const amount = Math.max(0, 2 - amountGap(template, candidate) * 4);
  const date = Math.max(0, 1 - dayDistance(candidate.date, buildDateInMonth(month, template.dayOfMonth)) / 30);
  return category + amount + date;
}

/** Only unambiguous pairs: the rule has a single strong candidate and that candidate is strong for no other rule. */
export function findAutoLinks({ month, templates, candidates, dismissed }: RecurringAutoLinkInput): RecurringAutoLink[] {
  const pairs = templates.flatMap((template) =>
    candidates
      .filter((candidate) => !dismissed.has(`${template.id}:${candidate.id}`) && isStrongMatch(template, candidate, month))
      .map((candidate) => ({ templateId: template.id, candidate }))
  );
  const count = (key: (pair: RecurringAutoLink) => string) =>
    pairs.reduce((totals, pair) => totals.set(key(pair), (totals.get(key(pair)) ?? 0) + 1), new Map<string, number>());
  const perTemplate = count((pair) => pair.templateId);
  const perCandidate = count((pair) => pair.candidate.id);
  return pairs.filter((pair) => perTemplate.get(pair.templateId) === 1 && perCandidate.get(pair.candidate.id) === 1);
}
