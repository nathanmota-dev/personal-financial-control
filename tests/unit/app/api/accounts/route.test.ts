import { expect, it, vi } from "vitest";
import { guardCases, request, routeDatabase } from "../../../helpers/route";
import * as route from "@/app/api/accounts/route";
import { getFinanceDatabase } from "@/lib/db";

routeDatabase();
guardCases(route);
it("creates an account, persists cents and lists it with private caching", async () => {
  const response = await route.POST(
    request("POST", { name: "Cash", type: "cash", initialBalanceCents: 12345 }),
  );
  expect(response.status).toBe(201);
  const { account } = await response.json();
  expect(account).toMatchObject({ name: "Cash", initialBalanceCents: 12345 });
  const listed = await route.GET(request());
  expect((await listed.json()).accounts).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: account.id, name: "Cash" }),
    ]),
  );
  expect(listed.headers.get("Cache-Control")).toBe("private, no-store");
});
it("reports payload validation and malformed JSON", async () => {
  expect((await route.POST(request("POST", { name: "" }))).status).toBe(400);
  expect(
    (
      await route.POST(
        new Request("http://localhost/api/accounts", {
          method: "POST",
          body: "{",
        }),
      )
    ).status,
  ).toBe(400);
});
it("answers an unexpected failure with a fixed text and logs it without values", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.mocked(getFinanceDatabase).mockRejectedValue(new Error("Failed query at /srv/app\nparams: 98765"));
  const response = await route.POST(request("POST", { name: "Cash", type: "cash", initialBalanceCents: 0 }));
  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({ ok: false, error: "Account creation failed" });
  expect(log.mock.calls[0][0]).toContain("Failed query");
  expect(log.mock.calls[0][0]).not.toContain("98765");
  log.mockRestore();
});
it("does not echo malformed JSON", async () => {
  const response = await route.POST(new Request("http://localhost/api/accounts", { method: "POST", body: "Maria 123" }));
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ ok: false, error: "Invalid JSON body." });
});
