import type { AiPendingGroup } from "@/lib/interfaces/ai-categorization";
import {
  BUSINESS_WORDS, CONNECTORS, FINANCE_WORDS, GIVEN_NAMES, INSTITUTIONS, LEGAL_SUFFIXES, SAFE_WORDS, TRANSFER_DETAILS, TRANSFER_WORDS,
} from "./transfer-vocabulary";

/** Stands for a hidden name in the prompt. */
export const PERSON_MASK = "[pessoa]";
const DOCUMENT_MASK = "[documento]";

/** A full CPF, or one the bank already masked, as in ***.123.456-**. */
const PERSON_DOCUMENT = /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)|[*•x]{2,3}\.?\d{3}\.?\d{3}/i;
/** Six or more digits, as in documents, phones and account numbers, including the end of a company document. */
const LONG_NUMBER = /\d(?:[.-]?\d){5,}(?:\/\d{4}-?\d{2})?/g;
const MASKED_DOCUMENT = /[*•]{2,3}[.\d\-/*•]*/g;

function tokenize(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase()
    .replace(/\bPIX(?=[A-Z])/g, "PIX ")
    .replace(/\bS\s?[/.]\s?A\b/g, " ")
    .replace(/[^A-Z0-9]+/g, " ").trim()
    .replace(INSTITUTIONS, "BANCO")
    .split(" ").filter(Boolean);
}

const isTransfer = (tokens: string[]) => tokens.some((token) => TRANSFER_WORDS.has(token));
const startsWithPerson = (tokens: string[]) => GIVEN_NAMES.has(tokens[0] ?? "");
const isBankTerm = (token: string) => TRANSFER_WORDS.has(token) || TRANSFER_DETAILS.has(token) || FINANCE_WORDS.has(token);

/** Proof that the other side is a company: a legal suffix of its own, or a name that starts with a kind of business. */
function namesCompany(tokens: string[]) {
  const bank = tokens.findIndex((token) => FINANCE_WORDS.has(token));
  const counterparty = bank < 0 ? tokens : tokens.slice(0, bank);
  if (counterparty.some((token) => LEGAL_SUFFIXES.has(token))) return true;
  const first = tokens.find((token) => !isBankTerm(token) && !CONNECTORS.has(token) && !/^\d+$/.test(token));
  return first !== undefined && BUSINESS_WORDS.has(first);
}

/** Keeps only words known to be harmless; everything else in a transfer may be somebody's name. */
function maskTokens(tokens: string[]) {
  const kinds = tokens.filter((token) => !/^\d+$/.test(token)).map((token) => {
    if (CONNECTORS.has(token)) return { token, kind: "connector" };
    return { token, kind: isBankTerm(token) || BUSINESS_WORDS.has(token) || LEGAL_SUFFIXES.has(token) || SAFE_WORDS.has(token) ? "safe" : "name" };
  });
  const output: string[] = [];
  kinds.forEach(({ token, kind }, index) => {
    if (kind === "safe") output.push(token);
    else if (kind === "name" && output.at(-1) !== PERSON_MASK) output.push(PERSON_MASK);
    else if (kind === "connector" && output.at(-1) !== PERSON_MASK && kinds[index + 1]?.kind === "safe") output.push(token);
  });
  return output.join(" ");
}

function maskDocuments(text: string) {
  return text.replace(MASKED_DOCUMENT, DOCUMENT_MASK).replace(LONG_NUMBER, DOCUMENT_MASK);
}

/**
 * Prepares one description for a provider outside this machine. The text of a transfer, or of anything with a CPF or a
 * first name in front, stays only when it clearly names a company; when in doubt the name is hidden, and the words that
 * help to choose a category are kept. Elsewhere only documents are hidden.
 */
export function maskPeople(text: string, evidence = text): string {
  const tokens = tokenize(text);
  const evidenceTokens = tokenize(evidence);
  const transfer = isTransfer(tokens) || isTransfer(evidenceTokens);
  const document = PERSON_DOCUMENT.test(text) || PERSON_DOCUMENT.test(evidence);
  if (!transfer && !document && !startsWithPerson(tokens)) return maskDocuments(text);
  // A company never comes with a CPF in a transfer, but a purchase can show other numbers of the same length.
  const company = !(transfer && document) && namesCompany(tokens) && namesCompany(evidenceTokens);
  return company ? maskDocuments(text) : maskTokens(tokens);
}

/** The raw sample can show what normalization removed, such as a CPF, so both texts follow the same decision. */
export function maskPendingGroup(group: AiPendingGroup) {
  return {
    description: maskPeople(group.normalizedDescription, group.sampleDescription),
    original: maskPeople(group.sampleDescription, group.normalizedDescription),
  };
}
