import { LoadingFields, LoadingPage, LoadingPanel, LoadingRows } from "./primitives";

export function ChangeHistorySkeleton() {
  return <LoadingPage label="histórico de alterações" actions={1} className="min-[100.0625rem]:space-y-5">
    <LoadingPanel>
      <LoadingFields count={2} />
      <LoadingRows count={8} columns={3} />
    </LoadingPanel>
  </LoadingPage>;
}
