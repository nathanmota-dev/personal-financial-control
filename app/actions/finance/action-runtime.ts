import { runWithChangeOrigin } from "@/lib/db/change-origin";
import type { FinanceActionResult } from "@/lib/interfaces/finance-actions";
import { DomainError } from "@/lib/server/errors";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { replicaError } from "@/lib/db/replica-errors";


export function revalidateFinanceViews() {
  [
    "/",
    "/dashboard",
    "/budgets",
    "/transactions",
    "/reports",
    "/recurring",
    "/projected-balance",
    "/investments",
    "/investments/portfolio",
    "/reserve",
    "/goals",
    "/credit-card",
    "/settings/rules",
    "/settings/history",
  ].forEach((path) => {
    revalidatePath(path);
  });
}

export function validationError(error: ZodError) {
  const issue = error.issues[0];
  const rawField = issue?.path[0];
  const field = typeof rawField === "string" ? rawField : undefined;

  if (field === "name" || field === "description") {
    return {
      code: "INVALID_NAME",
      message: "Informe um nome ou descrição.",
      field: field === "description" ? "name" : field,
    };
  }

  if (field === "amountCents") {
    return {
      code: "INVALID_AMOUNT",
      message: "Informe um valor maior que zero.",
      field,
    };
  }

  return {
    code: "VALIDATION_ERROR",
    message: issue?.message ?? "Confira os dados informados.",
    field,
  };
}

export function actionError(error: unknown) {
  error = replicaError(error) ?? error;
  if (error instanceof DomainError) {
    return {
      code: error.code,
      message: error.message,
    };
  }

  if (error instanceof ZodError) {
    return validationError(error);
  }

  return {
    code: "FINANCE_ACTION_FAILED",
    message: "Não foi possível concluir esta operação.",
  };
}

/** For the actions that let the error reach the form. */
export async function runScreenChange<T>(operation: () => Promise<T>): Promise<T> {
  const data = await runWithChangeOrigin("screen", operation);
  revalidateFinanceViews();
  return data;
}

export async function runFinanceAction<T>(operation: () => Promise<T>): Promise<FinanceActionResult<T>> {
  try {
    return { ok: true, data: await runScreenChange(operation) };
  } catch (error) {
    return { ok: false, error: actionError(error) };
  }
}
