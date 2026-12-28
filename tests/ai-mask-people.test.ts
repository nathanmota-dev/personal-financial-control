import { describe, expect, it } from "vitest";

import type { AiConfig, AiPendingGroup } from "@/lib/interfaces/ai-categorization";
import { buildCategoryBatches, buildCategorySystemPrompt } from "@/lib/server/ai/category-prompt";
import { createAiCategorySuggester } from "@/lib/server/ai/category-suggester";
import { staysOnThisMachine } from "@/lib/server/ai/data-locality";
import { maskPeople } from "@/lib/server/ai/mask-people";
import { normalizeDescription } from "@/lib/server/pluggy/normalize-description";

describe("hiding people in transfers", () => {
  it.each([
    ["PIX ENVIADO MARIA DA SILVA", "PIX ENVIADO [pessoa]"],
    ["Pix enviado: João Souza", "PIX ENVIADO [pessoa]"],
    ["PIX TRANSF MARIA S12/03", "PIX TRANSF [pessoa]"],
    ["PIXMARIA SILVA", "PIX [pessoa]"],
    ["TED 341 0001 JOSE CARLOS", "TED [pessoa]"],
    ["Valor recebido de Ana Lima", "VALOR RECEBIDO [pessoa]"],
    ["PIX MARIA DE SÁ", "PIX [pessoa]"],
    ["Maria da Silva", "[pessoa]"],
    ["Keila Souza 123.456.789-09", "[pessoa]"],
    ["MARIA SILVA FARMACIA", "[pessoa] FARMACIA"],
    ["Transferência enviada pelo Pix - MARIA SILVA - •••.123.456-•• - NU PAGAMENTOS - IP (0260) Agência: 1 Conta: 1234567-8", "TRANSFERENCIA ENVIADA PELO PIX [pessoa] BANCO IP AGENCIA CONTA"],
  ])("masks %j", (text, expected) => {
    expect(maskPeople(text)).toBe(expected);
  });

  it.each([
    "PIX MARIA SILVA MERCADO PAGO INSTITUICAO DE PAGAMENTO LTDA",
    "PIX MERCADO PAGO MARIA SILVA",
    "PIX MARIA SILVA STONE S.A.",
    "PIX MARIA SILVA BANCO XYZ LTDA",
    "PIX MERCADO MARIA SILVA 123.456.789-09",
  ])("does not take the bank, or a document, as proof of a company in %j", (text) => {
    expect(maskPeople(text)).not.toMatch(/MARIA|SILVA|123/);
  });

  it.each([
    "PIX QRS PADARIA SOL12/03",
    "Transferência enviada: Mercado São José",
    "PIX ENVIADO ALFA BETA LTDA",
    "TED ALFA COMERCIO EIRELI BANCO DO BRASIL",
    "DROGA RAIA 10/03",
    "MERCADO CENTRAL",
    "PIX",
  ])("keeps the merchant in %j", (text) => {
    expect(maskPeople(text)).toBe(text);
  });

  it("keeps the words that help to categorize a transfer whose name is in doubt", () => {
    expect(maskPeople("PIX ENVIADO ALUGUEL MARIA SILVA")).toBe("PIX ENVIADO ALUGUEL [pessoa]");
    expect(maskPeople("PIX ENVIADO SANTA MARIA FARMACIA")).toBe("PIX ENVIADO [pessoa] FARMACIA");
    expect(maskPeople("PIX ENVIADO IFOOD")).toBe("PIX ENVIADO IFOOD");
  });

  it("hides documents everywhere", () => {
    expect(maskPeople("POSTO CENTRAL 11987654321")).toBe("POSTO CENTRAL [documento]");
    expect(maskPeople("UBER TRIP 4002123456")).toBe("UBER TRIP [documento]");
    expect(maskPeople("PIX MERCADO SOL LTDA 12.345.678/0001-90")).toBe("PIX MERCADO SOL LTDA [documento]");
  });
});

const sample = (sampleDescription: string): AiPendingGroup => ({ normalizedDescription: normalizeDescription(sampleDescription), direction: "expense", sampleDescription, occurrences: 1 });
const request = {
  categories: [{ id: "uuid-food", name: "Mercado", group: "variable_expense" as const, description: null }],
  examples: [
    { normalizedDescription: "PADARIA SOL", direction: "expense" as const, categoryId: "uuid-food" },
    { normalizedDescription: "PIX ENVIADO CARLA NUNES", direction: "expense" as const, categoryId: "uuid-food" },
  ],
  pending: [sample("PIX ENVIADO MARIA SILVA 123.456.789-09"), sample("PIX MERCADO JOAO 987.654.321-00"), sample("PADARIA LUA 10/03")],
};
const people = /MARIA|SILVA|CARLA|NUNES|JOAO|123\.456|987\.654/i;

describe("category prompt privacy", () => {
  it("leaves no person in the pending items, the original text or the examples", () => {
    const [{ payload }] = buildCategoryBatches(request);
    expect(JSON.stringify(payload)).not.toMatch(people);
    expect(payload.exemplos).toEqual([{ descricao: "PADARIA SOL", direcao: "saida", categoria: "c1" }]);
    expect(payload.pendentes[2]).toMatchObject({ descricao: "PADARIA LUA", original: "PADARIA LUA 10/03" });
  });

  it("sends everything as it is when the model runs on this machine", () => {
    const [{ payload }] = buildCategoryBatches(request, { maskPeople: false });
    expect(payload.pendentes[0]).toMatchObject({ descricao: "PIX ENVIADO MARIA SILVA", original: "PIX ENVIADO MARIA SILVA 123.456.789-09" });
    expect(payload.exemplos).toHaveLength(2);
    expect(buildCategorySystemPrompt({ maskPeople: false })).not.toContain("[pessoa]");
    expect(buildCategorySystemPrompt()).toContain("[pessoa]");
  });

  it.each([
    [{ provider: "google", model: "m", connection: { kind: "apiKey", apiKey: "test-key" } }, false],
    [{ provider: "ollama", model: "m", connection: { kind: "local", baseUrl: "http://192.168.0.9:11434" } }, false],
    [{ provider: "ollama", model: "m", connection: { kind: "local", baseUrl: "http://localhost:11434" } }, true],
  ] as [AiConfig, boolean][])("maps the answers of %j back to the real records", async (config, seesNames) => {
    const prompts: string[] = [];
    const suggester = createAiCategorySuggester(config, async ({ payload }) => {
      prompts.push(JSON.stringify(payload));
      return payload.pendentes.map(({ id }) => ({ id, motivo: "ok", categoria: "c1", confianca: 1 }));
    });
    const suggestions = await suggester.suggest(request);
    expect(suggestions.map((item) => item.normalizedDescription)).toEqual(request.pending.map((item) => item.normalizedDescription));
    expect(people.test(prompts.join())).toBe(seesNames);
  });
});

describe("staying on this machine", () => {
  const local = (baseUrl: string, model = "llama3.2") => staysOnThisMachine({ model, connection: { kind: "local", baseUrl } });

  it.each(["http://localhost:11434", "http://LOCALHOST", "http://127.0.0.1:11434", "http://127.1:11434", "http://[::1]:11434", "https://127.8.9.1/ollama"])("accepts %s", (url) => {
    expect(local(url)).toBe(true);
  });

  it.each([
    "http://192.168.0.5:11434", "http://10.0.0.2", "http://host.docker.internal:11434", "http://localhost.example.com", "http://127.0.0.1.example.com",
    "http://0.0.0.0:11434", "https://ollama.com", "http://ollama:11434", "not a url",
  ])("refuses %s", (url) => {
    expect(local(url)).toBe(false);
  });

  it("refuses an Ollama cloud model and any provider with a key", () => {
    expect(local("http://localhost:11434", "gpt-oss:120b-cloud")).toBe(false);
    expect(local("http://localhost:11434", "glm-4.6:cloud")).toBe(false);
    expect(staysOnThisMachine({ model: "m", connection: { kind: "apiKey", apiKey: "test-key" } })).toBe(false);
  });
});
