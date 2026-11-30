import type { CategoryMarkerIconProps } from "@/lib/interfaces/category-catalog";
import { cn } from "@/lib/utils";

/** Emoji of a catalog category, or the colour dot of a custom one. */
export function CategoryMarkerIcon({ marker, muted, className }: CategoryMarkerIconProps) {
  return (
    <span aria-hidden="true" className={cn("flex w-5 shrink-0 items-center justify-center text-base leading-none", muted && "opacity-50 grayscale", className)}>
      {marker?.kind === "emoji"
        ? marker.emoji
        : <span className={cn("size-3.5 rounded-full ring-2 ring-card", !marker && "bg-content-subtle")} style={marker ? { backgroundColor: marker.color } : undefined} />}
    </span>
  );
}
