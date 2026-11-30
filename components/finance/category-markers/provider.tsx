"use client";

import { useMemo } from "react";

import { buildCategoryMarkers } from "@/lib/category-markers";
import type { CategoryMarkersProviderProps } from "@/lib/interfaces/category-catalog";

import { CategoryMarkersContext } from "./context";

export function CategoryMarkersProvider({ categories, children }: CategoryMarkersProviderProps) {
  const markers = useMemo(() => buildCategoryMarkers(categories), [categories]);
  return <CategoryMarkersContext value={markers}>{children}</CategoryMarkersContext>;
}
