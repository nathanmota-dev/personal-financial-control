import type { DashboardMonthResultBarProps } from "@/lib/interfaces/dashboard-month-result";
import { cn } from "@/lib/utils";

export function DashboardMonthResultBar({ segments }: DashboardMonthResultBarProps) {
  return (
    <div data-testid="month-result-bar" className="mt-6 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-surface">
      {segments.map((segment) => (
        <div key={segment.key} className={cn("h-full", segment.colorClassName)} style={{ width: `${segment.width}%` }} />
      ))}
    </div>
  );
}
