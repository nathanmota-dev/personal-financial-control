import { apiGuard } from "@/lib/auth/server";
import { readReportRequest } from "@/lib/server/report-request";
import { getReportView } from "@/lib/server/reports";
import { privateRoute, rejectRouteMethod } from "@/lib/server/route-response";
import { logUnexpectedError } from "@/lib/server/unexpected-error";

async function handleGET(request: Request) {
  const denied = await apiGuard(request);
  if (denied) return denied;
  const { selection, params } = readReportRequest(request);
  const view = params.get("view");
  if (!selection || (view !== "categories" && view !== "sources" && view !== "summary" && view !== "daily-expenses") || ((view === "summary" || view === "daily-expenses") && selection.mode !== "monthly")) {
    return Response.json({ error: "Período ou visualização inválidos." }, { status: 400 });
  }
  try {
    return Response.json(await getReportView(selection, view));
  } catch (error) {
    logUnexpectedError("reports", error);
    return Response.json({ error: "Não foi possível carregar os dados do relatório." }, { status: 500 });
  }
}

export const GET = privateRoute(handleGET);
export const HEAD = rejectRouteMethod;
export const OPTIONS = rejectRouteMethod;
