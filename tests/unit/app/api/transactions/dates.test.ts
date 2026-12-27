import { expect, it } from "vitest";
// The helper mocks the guard and the database, so it must load before the routes.
import { request, routeDatabase } from "../../../helpers/route";
import * as accountsRoute from "@/app/api/accounts/route";
import * as chargesRoute from "@/app/api/credit-card/charges/route";
import * as importRoute from "@/app/api/import/financial-json/route";
import * as route from "@/app/api/transactions/route";

const database = routeDatabase();

it("answers 400 to an impossible transaction date", async () => {
  const body = { accountId: database.checkingId, type: "expense", amountCents: 100, competenceMonth: "2026-02", description: "Market" };
  for (const transactionDate of ["2026-02-31", "2026-02-99", "2026-02-10T00:00:00Z"]) {
    expect((await route.POST(request("POST", { ...body, transactionDate }))).status).toBe(400);
  }
  expect((await (await route.GET(request())).json()).transactions).toHaveLength(0);
});

it("answers 400, not 500, to an invalid month filter", async () => {
  const response = await route.GET(request("GET", undefined, "?competenceMonth=2026-13"));
  expect(response.status).toBe(400);
  expect((await response.json()).error.code).toBe("INVALID_COMPETENCE");
});

it("answers 400 to an impossible card purchase date", async () => {
  const response = await chargesRoute.POST(request("POST", {
    accountId: database.checkingId, categoryId: database.checkingId, description: "Shop",
    purchaseDate: "2026-02-31", totalAmountCents: 100, installmentCount: 1,
  }));
  expect(response.status).toBe(400);
  expect((await response.json()).error).toEqual({ code: "INVALID_DATE", message: "Date must be a valid calendar date." });
});

it("does not create the account of a JSON import with an impossible date", async () => {
  const payload = { Entradas: [{ name: "Salário", value: 10 }], context: { accountName: "Imported", transactionDate: "2026-02-31" } };
  const response = await importRoute.POST(request("POST", payload));
  expect(response.status).toBe(400);
  expect(await (await accountsRoute.GET(request())).text()).not.toContain("Imported");
});
