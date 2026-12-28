import type { ReactNode } from "react";

import type { BalanceSource } from "@/lib/interfaces/account-balance";
import type {
DailyProjection,
ProjectedBalancePeriod,
ProjectionCalendarDay,
ProjectionEvent,
ProjectionSimulation,
ProjectionStatus,
ProjectionSummary,
ProjectionSummaryAlert,
} from "@/lib/interfaces/projected-balance";

export type ProjectedBalanceAccountOption = {
  id: string;
  name: string;
  type: "checking" | "savings" | "cash";
  currentBalanceCents: number;
};

export type ProjectedBalanceCreditAccountOption = {
  id: string;
  name: string;
  creditDueDay: number;
};

export type ProjectedBalanceProjection = {
  summary: ProjectionSummary;
  daily: DailyProjection[];
  /** Where the starting balance comes from. */
  balanceSource?: BalanceSource;
};

export type ProjectedBalanceFilterState = {
  period: ProjectedBalancePeriod;
  startDate: string;
  endDate: string;
  accountId?: string;
  minimumReserveCents: number;
  includeCreditCard: boolean;
  includeInvestments: boolean;
  includeSavings: boolean;
  includeTransfers: boolean;
};

export type ProjectedBalanceViewProps = {
  projection: ProjectedBalanceProjection | null;
  accounts: ProjectedBalanceAccountOption[];
  creditAccounts: ProjectedBalanceCreditAccountOption[];
  filters: ProjectedBalanceFilterState;
  loadError?: string;
};

export type ProjectedBalanceChartPoint = {
  date: string;
  label: string;
  balance: number;
  zero: number;
  minimumReserve?: number;
  status: ProjectionStatus;
  statusLabel: string;
};

export type ProjectionFiltersProps = {
  accounts: ProjectedBalanceAccountOption[];
  creditAccounts: ProjectedBalanceCreditAccountOption[];
  filters: ProjectedBalanceFilterState;
};

export type ProjectionSummaryCardsProps = {
  summary: ProjectionSummary;
  balanceSource?: BalanceSource;
  selectedAccountName?: string;
};

export type ProjectionMarginCardProps = {
  summary: ProjectionSummary;
};

export type ProjectionAlertsProps = {
  alerts: ProjectionSummaryAlert[];
};

export type ProjectedBalanceChartPlotProps = {
  data: ProjectedBalanceChartPoint[];
  minimumReserveCents: number;
};

export type ProjectedBalanceChartProps = {
  daily: DailyProjection[];
  minimumReserveCents: number;
};

export type DailyProjectionTableProps = {
  daily: DailyProjection[];
  onSelectDay: (day: DailyProjection) => void;
};

export type ProjectedBalanceCalendarProps = {
  daily: DailyProjection[];
  onSelectDay: (day: DailyProjection) => void;
};

export type ProjectionCalendarNavProps = {
  firstMonth: string;
  lastMonth: string;
};

export type ProjectionCalendarDayItemProps = {
  calendarDay: ProjectionCalendarDay;
  onSelectDay: (day: DailyProjection) => void;
};

export type DailyProjectionExplorerProps = {
  actions?: ReactNode;
  daily: DailyProjection[];
  onRemoveSimulation: (simulationId: string) => void;
};

export type DayDetailSheetProps = {
  day: DailyProjection | null;
  onOpenChange: (open: boolean) => void;
  onRemoveSimulation?: (simulationId: string) => void;
};

export type EventRowProps = {
  event: ProjectionEvent;
  onRemoveSimulation?: (simulationId: string) => void;
};

export type ProjectionSimulationPanelProps = {
  accounts: ProjectedBalanceAccountOption[];
  filters: ProjectedBalanceFilterState;
  simulations: ProjectionSimulation[];
  onAddSimulation: (simulation: ProjectionSimulation) => void;
  onRemoveSimulation: (simulationId: string) => void;
  onClearSimulations: () => void;
};

export type ProjectionSimulationDialogProps = {
  accounts: ProjectedBalanceAccountOption[];
  filters: ProjectedBalanceFilterState;
  onAddSimulation: (simulation: ProjectionSimulation) => void;
};

export type MetricCardTone = "cyan" | "emerald" | "sky" | "amber" | "rose";

export type MetricCardProps = {
  label: string;
  value: ReactNode;
  description: string;
  icon: ReactNode;
  tone: MetricCardTone;
};

export type StatusBadgeProps = {
  status: ProjectionStatus;
};

export type MobileDayMetricProps = {
  label: string;
  value: ReactNode;
  className: string;
};

export type DetailMetricTone = "slate" | "cyan" | "emerald" | "sky" | "blue" | "rose";

export type DetailMetricProps = {
  label: string;
  value: ReactNode;
  tone?: DetailMetricTone;
};

export type FilterFieldProps = {
  label: string;
  children: ReactNode;
};

export type ToggleFilterProps = {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange: (checked: boolean) => void;
};
