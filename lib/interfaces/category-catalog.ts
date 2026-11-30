import type { ReactNode } from "react";
import type { CategoryRow } from "@/lib/interfaces/components/settings-view";

export type CategoryCatalogEntry = {
  name: string;
  group: CategoryRow["group"];
  emoji: string;
  /** Other names that should resolve to this entry (lower-case, accent-free). */
  aliases?: string[];
};

/** How a category is drawn: a catalog emoji, or a distinct colour for custom ones. */
export type CategoryMarker = { kind: "emoji"; emoji: string } | { kind: "color"; color: string };

/** Category identity the marker provider needs: the id orders custom colours, the name finds the emoji. */
export type CategoryMarkerSource = Pick<CategoryRow, "id" | "name">;

export type CategoryMarkersProviderProps = {
  /** Every category, archived ones included, so colours match the Settings list. */
  categories: CategoryMarkerSource[];
  children: ReactNode;
};

export type CategoryMarkerIconProps = {
  marker: CategoryMarker | undefined;
  muted?: boolean;
  className?: string;
};

export type CategoryOptionLabelProps = {
  category: CategoryMarkerSource;
  className?: string;
};

export type CategoryGroupPickerProps = {
  name: string;
  value: CategoryRow["group"];
  onValueChange: (group: CategoryRow["group"]) => void;
  "aria-labelledby"?: string;
};

export type CategoryPreviewProps = {
  name: string;
  group: CategoryRow["group"];
  marker: CategoryMarker | undefined;
};
