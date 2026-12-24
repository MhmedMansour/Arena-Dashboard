import React from "react";
import type { LucideIcon } from "lucide-react";
import { MainTabId } from "../types/mhmed";

/**
 * 3D-style icon tile (Nocturne 2027).
 * A glossy, bevelled tile with a coloured volume, specular highlight and
 * contact shadow; the glyph floats above it and tilts on hover.
 */
export type Icon3DTone = "amber" | "cobalt" | "gold" | "rose" | "mint" | "steel" | "violet";

export const TAB_TONES: Record<MainTabId, Icon3DTone> = {
  overview: "amber",
  calendar: "rose",
  cv: "cobalt",
  projects: "gold",
  om: "mint",
  carpet: "violet",
  samples: "amber",
  files: "cobalt",
  certificates: "gold",
  archive: "steel",
  settings: "steel",
};

interface Icon3DProps {
  icon: LucideIcon;
  tone?: Icon3DTone;
  size?: number;
  active?: boolean;
  className?: string;
}

export const Icon3D: React.FC<Icon3DProps> = ({
  icon: Glyph,
  tone = "steel",
  size = 36,
  active = false,
  className = "",
}) => {
  const glyphSize = Math.round(size * 0.5);
  return (
    <span
      className={`icon3d icon3d-${tone} ${active ? "is-active" : ""} ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <span className="icon3d-glyph">
        <Glyph size={glyphSize} strokeWidth={2.2} />
      </span>
    </span>
  );
};
