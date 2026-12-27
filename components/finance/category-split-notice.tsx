"use client";

import { TriangleAlert } from "lucide-react";
import { useEffect, useRef } from "react";

export function CategorySplitNotice() {
  const ref = useRef<HTMLParagraphElement>(null);
  // On short screens it opens below the fold; the bottom margin keeps it clear of the sticky footer.
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <p ref={ref} role="status" className="flex scroll-mb-32 items-start gap-2 rounded-xl border border-warning/25 bg-warning/10 px-3 py-2.5 text-xs text-content">
      <TriangleAlert aria-hidden className="mt-px size-3.5 shrink-0 text-warning" />
      <span>Os lançamentos já feitos nesta categoria acompanham a mudança: a divisão entre gastos fixos e variáveis dos meses anteriores também muda.</span>
    </p>
  );
}
