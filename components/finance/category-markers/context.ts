"use client";

import { createContext, useContext } from "react";

import { findCatalogCategory } from "@/lib/category-markers";
import type { CategoryMarker, CategoryMarkerSource } from "@/lib/interfaces/category-catalog";

export const CategoryMarkersContext = createContext<ReadonlyMap<string, CategoryMarker>>(new Map());

/**
 * Marker of one category, as Settings draws it. Outside the provider, or for a category
 * created after the last refresh, a catalog name still gets its emoji.
 */
export function useCategoryMarker(category: CategoryMarkerSource): CategoryMarker | undefined {
  const marker = useContext(CategoryMarkersContext).get(category.id);
  if (marker) return marker;
  const entry = findCatalogCategory(category.name);
  return entry ? { kind: "emoji", emoji: entry.emoji } : undefined;
}
