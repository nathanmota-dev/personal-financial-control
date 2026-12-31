import type { PluggyCategoryRuleDirection, PluggyCategoryRuleIndex, PluggyCategoryRuleTarget } from "@/lib/interfaces/pluggy-category-rules";
import { invariant } from "@/lib/server/errors";
import { normalizeDescription } from "./normalize-description";

export const MIN_CONTAINS_CHARACTERS = 3;

/** Words that a bank writes on unrelated entries. A rule made only of them would catch almost everything. */
const GENERIC_WORDS = new Set("PIX TED DOC TEV TRANSF TRANSFERENCIA TRANSFERENCIAS ENVIADO ENVIADA RECEBIDO RECEBIDA PAGAMENTO PAGTO PGTO COMPRA DEBITO CREDITO CARTAO BANCO CONTA QR CODE DE DA DO PARA POR NO NA EM E A O".split(" "));

export const ruleKey = ({ direction, normalizedDescription }: PluggyCategoryRuleTarget) => `${direction}:${normalizedDescription}`;

/** An exact rule wins over any `contains` one, and the longest text wins among those: it says more about the entry. */
export function matchRule(index: PluggyCategoryRuleIndex, target: PluggyCategoryRuleTarget) {
  return index.exact.get(ruleKey(target))
    ?? index.contains.find((rule) => rule.direction === target.direction && target.normalizedDescription.includes(rule.normalizedDescription))
    ?? null;
}

export function resolveRuleCategory(index: PluggyCategoryRuleIndex, description: string, direction: PluggyCategoryRuleDirection) {
  return matchRule(index, { direction, normalizedDescription: normalizeDescription(description) })?.categoryId ?? null;
}

/** Ties are broken by the text, so the same entry always finds the same rule. */
export function compareContainsRules(left: PluggyCategoryRuleTarget, right: PluggyCategoryRuleTarget) {
  return right.normalizedDescription.length - left.normalizedDescription.length || (left.normalizedDescription < right.normalizedDescription ? -1 : 1);
}

export function assertContainsText(text: string) {
  const words = text.match(/[\p{L}\p{N}]+/gu) ?? [];
  invariant(words.join("").length >= MIN_CONTAINS_CHARACTERS, "CATEGORY_RULE_TEXT_TOO_SHORT", "Para usar “contém”, informe um texto com pelo menos 3 letras ou números.");
  invariant(words.some((word) => !GENERIC_WORDS.has(word)), "CATEGORY_RULE_TEXT_TOO_GENERIC", "Este texto aparece em lançamentos sem relação entre si. Inclua um nome ou uma loja.");
}
