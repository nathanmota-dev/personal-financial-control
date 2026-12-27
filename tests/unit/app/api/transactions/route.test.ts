import { expect, it } from "vitest";
import { guardCases, request, routeDatabase } from "../../../helpers/route";
import * as route from "@/app/api/transactions/route";
import { defaultCategoryIds } from "@/lib/category-defaults";

const database = routeDatabase();
guardCases(route);
it("creates real income and filters it by competence month", async () => {
  const response = await route.POST(
    request("POST", {
      accountId: database.checkingId,
      categoryId: defaultCategoryIds.salary,
      type: "income",
      amountCents: 12345,
      transactionDate: "2026-07-16",
      competenceMonth: "2026-07",
      description: "API income",
    }),
  );
  expect(response.status).toBe(201);
  expect((await response.json()).transaction).toMatchObject({
    amountCents: 12345,
    description: "API income",
  });
  expect((await (await route.GET(request())).json()).transactions).toHaveLength(
    1,
  );
  expect(
    (
      await (
        await route.GET(request("GET", undefined, "?competenceMonth=2026-08"))
      ).json()
    ).transactions,
  ).toHaveLength(0);
  expect((await route.POST(request("POST", {}))).status).toBe(400);
});
it("refuses a common transaction on a credit card account", async () => {
  const response = await route.POST(
    request("POST", {
      accountId: database.creditId,
      type: "expense",
      amountCents: 1000,
      transactionDate: "2026-07-16",
      competenceMonth: "2026-07",
      description: "Card expense",
    }),
  );
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({
    ok: false,
    error:
      "Common transactions cannot use a credit card account. Record a card purchase instead.",
  });
  expect((await (await route.GET(request())).json()).transactions).toEqual([]);
});
