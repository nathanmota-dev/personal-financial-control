import { LoadingBar, LoadingPage, LoadingPanel, LoadingRows } from "./primitives";

export function CategoryRulesSkeleton() {
  return <LoadingPage label="regras de categoria" actions={1} className="min-[100.0625rem]:space-y-5">
    <LoadingPanel>
      <LoadingBar className="h-10 w-full rounded-xl bg-surface-raised" />
      <LoadingRows count={6} columns={4} />
    </LoadingPanel>
  </LoadingPage>;
}
