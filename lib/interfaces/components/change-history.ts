import type { ChangeFieldView, ChangeHistoryFilters, ChangeHistoryPage, ChangeHistoryView, ChangeValue } from "@/lib/interfaces/change-history";

export type ChangeHistoryViewProps = { history: ChangeHistoryPage; filters: ChangeHistoryFilters; loadError: boolean };
export type ChangeHistoryFiltersProps = { filters: ChangeHistoryFilters };
export type ChangeHistoryRowProps = { change: ChangeHistoryView };
export type ChangeFieldProps = { field: ChangeFieldView };
export type ChangeValueProps = { kind: ChangeFieldView["kind"]; value: ChangeValue };
