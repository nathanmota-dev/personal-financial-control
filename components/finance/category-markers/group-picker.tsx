"use client";

import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { CATEGORY_GROUP_DISPLAY, CATEGORY_GROUP_HINTS } from "@/lib/category-markers";
import { categoryGroupLabels } from "@/lib/finance-ui";
import type { CategoryGroupPickerProps } from "@/lib/interfaces/category-catalog";
import type { CategoryRow } from "@/lib/interfaces/finance-fields";
import { cn } from "@/lib/utils";

/** Group of a category as tiles, each with the dot colour Settings uses for the group. */
export function CategoryGroupPicker({ name, value, onValueChange, "aria-labelledby": labelledBy }: CategoryGroupPickerProps) {
  return (
    <RadioGroup
      name={name}
      value={value}
      onValueChange={(next) => onValueChange(next as CategoryRow["group"])}
      aria-labelledby={labelledBy}
      className="grid grid-cols-1 gap-2 sm:grid-cols-2"
    >
      {CATEGORY_GROUP_DISPLAY.map(({ group, dotClassName }) => (
        <label
          key={group}
          className="flex cursor-pointer items-center gap-3 rounded-[14px] border border-border bg-card px-3.5 py-3 transition-colors hover:bg-muted has-[[data-state=checked]]:border-brand has-[[data-state=checked]]:bg-brand/10"
        >
          <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", dotClassName)} />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold text-content-strong">{categoryGroupLabels[group]}</span>
            <span className="block truncate text-[11px] text-content-muted">{CATEGORY_GROUP_HINTS[group]}</span>
          </span>
          <RadioGroupItem
            value={group}
            aria-label={categoryGroupLabels[group]}
            className="data-[state=checked]:border-primary data-[state=checked]:bg-primary"
          />
        </label>
      ))}
    </RadioGroup>
  );
}
