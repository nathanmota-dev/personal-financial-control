import { domainErrorResponse } from "@/lib/server/domain-error-response";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { DomainError } from "@/lib/server/errors";
import { logUnexpectedError } from "@/lib/server/unexpected-error";

export function revalidateGoalViews() {
  [
    "/",
    "/dashboard",
    "/transactions",
    "/projected-balance",
    "/investments",
    "/goals",
  ].forEach((path) => {
    revalidatePath(path);
  });
}

export function okJson(data: unknown, init?: ResponseInit) {
  return NextResponse.json(
    {
      ok: true,
      data,
    },
    init
  );
}

export function noStoreJson(data: unknown) {
  return okJson(data, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

export function goalApiError(
  error: unknown,
  fallback: {
    code: string;
    message: string;
    invalidCode: string;
    invalidMessage: string;
  }
) {
  if (error instanceof DomainError) {
    return domainErrorResponse(error);
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: fallback.invalidCode,
          message: fallback.invalidMessage,
          issues: error.issues,
        },
      },
      { status: 400 }
    );
  }

  if (error instanceof SyntaxError) {
    return NextResponse.json(
      { ok: false, error: { code: fallback.invalidCode, message: fallback.invalidMessage } },
      { status: 400 }
    );
  }

  logUnexpectedError(fallback.code, error);
  return NextResponse.json(
    {
      ok: false,
      error: {
        code: fallback.code,
        message: fallback.message,
      },
    },
    { status: 500 }
  );
}
