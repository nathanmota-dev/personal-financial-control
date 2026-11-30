import type { LucideIcon } from "lucide-react";
import type { Dialog as DialogPrimitive } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";

export type Tone =
  | "brand"
  | "success"
  | "danger"
  | "warning"
  | "violet"
  | "neutral"
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8";

export type IconTileProps = {
  tone?: Tone;
  size?: "sm" | "md" | "lg";
  children: ReactNode;
  className?: string;
};

export type ToneChipProps = {
  tone?: Tone;
  icon?: ReactNode;
  dot?: boolean;
  children: ReactNode;
  className?: string;
};

export type CategoryChipProps = {
  name?: string | null;
  className?: string;
};

export type MeterProps = {
  value: number;
  tone?: Tone;
  striped?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
};

export type RingProgressProps = {
  value: number;
  tone?: Tone;
  size?: number;
  stroke?: number;
  children?: ReactNode;
  className?: string;
};

export type DateGroupLabelProps = {
  date: string;
  total?: ReactNode;
};

export type StatGridItem = {
  label: string;
  value: ReactNode;
  hint: ReactNode;
  icon: LucideIcon;
  className?: string;
};

export type StatGridProps = {
  stats: StatGridItem[];
};

export type AlertListItemProps = {
  danger: boolean;
  title: ReactNode;
  detail: ReactNode;
};

/** Shared header of every dialog: a 3D illustration, a micro-label and the title block. */
export type DialogHeaderProps = ComponentProps<"div"> & {
  /** 3D illustration (`/images/*.webp`) shown at the top-right corner, as on the cards. */
  illustration?: string;
  /** Micro-label above the title, such as the area of the app. */
  eyebrow?: ReactNode;
};

export type DialogFooterProps = ComponentProps<"div"> & {
  showCloseButton?: boolean;
  /** Renders a secondary button that closes the dialog before the main actions. */
  cancelLabel?: string;
};

export type DialogTitleProps = ComponentProps<typeof DialogPrimitive.Title> & {
  /** Appends the brand dot used by page titles. Skipped when the text ends in punctuation. */
  dot?: boolean;
};
