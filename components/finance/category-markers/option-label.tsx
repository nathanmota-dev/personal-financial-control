"use client";

import type { CategoryOptionLabelProps } from "@/lib/interfaces/category-catalog";
import { cn } from "@/lib/utils";

import { useCategoryMarker } from "./context";
import { CategoryMarkerIcon } from "./marker-icon";

/** Category name with its marker, for select options and other pickers. */
export function CategoryOptionLabel({ category, className }: CategoryOptionLabelProps) {
  const marker = useCategoryMarker(category);
  return (
    <span className={cn("flex min-w-0 items-center gap-2", className)}>
      <CategoryMarkerIcon marker={marker} />
      <span data-user-content className="truncate">{category.name}</span>
    </span>
  );
}
