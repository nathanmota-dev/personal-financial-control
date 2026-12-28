import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

import { databaseUnavailable } from "@/lib/db/replica-errors";
import { DomainError } from "@/lib/server/errors";
import { textErrorResponse } from "@/lib/server/text-error-response";
import { logUnexpectedError } from "@/lib/server/unexpected-error";

let log: ReturnType<typeof vi.spyOn>;
const logged = () => log.mock.calls.map((call: unknown[]) => String(call[0])).join("\n");

beforeEach(() => { log = vi.spyOn(console, "error").mockImplementation(() => undefined); });
afterEach(() => { log.mockRestore(); });

describe("logging an unexpected error", () => {
  it("keeps name, code, place and causes", () => {
    const cause = Object.assign(new Error("UNIQUE constraint failed: accounts.id"), { code: "SQLITE_CONSTRAINT" });
    logUnexpectedError("accounts", new TypeError("boom", { cause }));
    expect(logged()).toContain("[accounts] TypeError: boom");
    expect(logged()).toMatch(/at .*unexpected-error\.test\.ts:\d+:\d+/);
    expect(logged()).toContain("caused by Error [SQLITE_CONSTRAINT]: UNIQUE constraint failed: accounts.id");
  });

  it.each([
    ["Failed query: insert into t values (?)\nparams: 123456,Maria", ["123456", "Maria"]],
    ["Failed query: select 1 params: 98765, Maria", ["98765", "Maria"]],
    ["Invalid value R$ 1.234,56 for \"Salário de Maria\"", ["234", "56", "Maria"]],
    ["Failed to parse URL from https://brapi.dev/api/quote/TEST3?token=segredo", ["segredo"]],
  ])("hides values in %j", (message, hidden) => {
    const error = new Error(message);
    logUnexpectedError("test", error);
    for (const value of hidden) expect(logged()).not.toContain(value);
  });

  it("never prints a thrown value that is not an error, nor an endless chain of causes", () => {
    logUnexpectedError("test", "Maria 123");
    expect(logged()).toBe("[test] non-error value (string)");
    const loop = new Error("loop"); loop.cause = loop;
    logUnexpectedError("test", loop);
    expect(logged().match(/caused by/g)).toHaveLength(3);
  });
});

describe("plain text error responses", () => {
  const respond = async (error: unknown) => {
    const response = textErrorResponse(error, "test", "Failed");
    return { status: response.status, body: await response.json() };
  };

  it("keeps the reason of a refusal and logs nothing", async () => {
    const invalid = new ZodError([{ code: "custom", path: ["name"], message: "Informe um nome." }]);
    expect(await respond(new DomainError("X", "Escolha outra conta.", 409))).toEqual({ status: 400, body: { ok: false, error: "Escolha outra conta." } });
    expect(await respond(invalid)).toEqual({ status: 400, body: { ok: false, error: invalid.message } });
    expect((await respond(databaseUnavailable())).status).toBe(503);
    expect(log).not.toHaveBeenCalled();
  });

  it("answers anything else with the fallback", async () => {
    expect(await respond(new Error("/srv/secret"))).toEqual({ status: 500, body: { ok: false, error: "Failed" } });
    expect(log).toHaveBeenCalledTimes(1);
  });
});
