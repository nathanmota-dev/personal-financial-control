import Link from "next/link";
import { History } from "lucide-react";

import type { ChangeHistoryLinkProps } from "@/lib/interfaces/transactions";

export function ChangeHistoryLink({ recordId }: ChangeHistoryLinkProps) {
  return (
    <Link href={`/settings/history?record=${encodeURIComponent(recordId)}`} className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-brand hover:underline">
      <History aria-hidden="true" className="size-3.5" />
      Ver histórico deste registro
    </Link>
  );
}
