import { LoadingBar, LoadingPage, LoadingPanel, LoadingRows } from "@/components/finance/loading/primitives";

export function NetWorthSkeleton() {
  return <LoadingPage label="patrimônio líquido" className="min-[100.0625rem]:space-y-5">
    <div className="grid gap-6 min-[100.0625rem]:gap-5 xl:grid-cols-[minmax(0,704fr)_minmax(0,390fr)]">
      <LoadingPanel><LoadingBar className="h-12 w-56" /><LoadingRows count={1} columns={4} /></LoadingPanel>
      <LoadingPanel><LoadingBar className="h-5 w-40" /><LoadingRows count={4} columns={1} /></LoadingPanel>
    </div>
    <LoadingPanel><LoadingBar className="h-6 w-48" /><LoadingBar className="h-[320px] w-full rounded-xl bg-surface-raised min-[100.0625rem]:h-[280px]" /></LoadingPanel>
    <LoadingPanel><LoadingRows count={6} columns={5} /></LoadingPanel>
  </LoadingPage>;
}
