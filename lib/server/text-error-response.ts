import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { databaseErrorResponse } from "@/lib/server/database-error-response";
import { DomainError } from "@/lib/server/errors";
import { logUnexpectedError } from "@/lib/server/unexpected-error";

function failure(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status });
}

/** For the routes whose `error` is a plain text: a refusal keeps its reason, anything unexpected only gets `fallback`. */
export function textErrorResponse(error: unknown, context: string, fallback: string) {
  const databaseFailure = databaseErrorResponse(error);
  if (databaseFailure) return databaseFailure;
  if (error instanceof DomainError || error instanceof ZodError) return failure(error.message, 400);
  if (error instanceof SyntaxError) return failure("Invalid JSON body.", 400);
  logUnexpectedError(context, error);
  return failure(fallback, 500);
}
