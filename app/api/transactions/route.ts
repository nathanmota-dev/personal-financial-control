import { databaseErrorResponse } from "@/lib/server/database-error-response";
import { domainErrorResponse } from "@/lib/server/domain-error-response";
import { DomainError } from "@/lib/server/errors";
import { apiGuard } from "@/lib/auth/server";
import { privateRoute,rejectRouteMethod } from "@/lib/server/route-response";
import { NextResponse } from "next/server";

import { createTransaction,listTransactions } from "@/lib/server/transactions";

async function handleGET(request: Request) {
  const denied = await apiGuard(request);
  if (denied) return denied;
  const month = new URL(request.url).searchParams.get("competenceMonth") ?? undefined;
  try {
    return NextResponse.json({ ok: true, transactions: await listTransactions({ competenceMonth: month }) });
  } catch (error) {
    if (error instanceof DomainError) return domainErrorResponse(error);
    throw error;
  }
}

async function handlePOST(request: Request) {
  const denied = await apiGuard(request);
  if (denied) return denied;
  try {
    const transaction = await createTransaction(await request.json());
    return NextResponse.json({ ok: true, transaction }, { status: 201 });
  } catch (error) {
    const databaseFailure = databaseErrorResponse(error);
    if (databaseFailure) return databaseFailure;
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Transaction creation failed" },
      { status: 400 }
    );
  }
}

export const GET = privateRoute(handleGET);

export const POST = privateRoute(handlePOST);

export const HEAD = rejectRouteMethod;
export const OPTIONS = rejectRouteMethod;
