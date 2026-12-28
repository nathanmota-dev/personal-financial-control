import { ArrowRight } from "lucide-react";

import { ChangeValue } from "@/components/finance/change-history/change-value";
import type { ChangeFieldProps } from "@/lib/interfaces/components/change-history";

export function ChangeField({ field: { label, kind, previous, next, isEdit } }: ChangeFieldProps) {
  return (
    <div className="flex max-w-full flex-wrap items-center gap-1.5">
      <dt className="text-content-muted">{label}</dt>
      <dd className="flex min-w-0 flex-wrap items-center gap-1.5 font-medium text-content-strong">
        {isEdit ? (
          <>
            <span className="text-content line-through"><ChangeValue kind={kind} value={previous} /></span>
            <ArrowRight aria-hidden="true" className="size-3 text-content-muted" />
            <span className="sr-only">para</span>
            <ChangeValue kind={kind} value={next} />
          </>
        ) : <ChangeValue kind={kind} value={next ?? previous} />}
      </dd>
    </div>
  );
}
