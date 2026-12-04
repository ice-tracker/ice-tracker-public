import React, { useState } from "react";
import { Cctv, ChevronDown } from "lucide-react";

export type MarkerKind = "abduction" | "sighting" | "poi" | "flock";

const markerFill: Record<MarkerKind, string> = {
  abduction: "var(--marker-abduction)",
  sighting: "var(--marker-sighting)",
  poi: "var(--marker-poi)",
  flock: "var(--marker-flock)",
};

const markerLabel: Record<MarkerKind, string> = {
  abduction: "Abduction",
  sighting: "Sighting",
  poi: "Place of Interest",
  flock: "Flock Camera",
};

/**
 * The map marker drawn small: coloured ring, purple disc, white glyph. Shared
 * by the legend and the sidebar cards so a list row and its dot on the map
 * read as the same thing. The map's own markers are canvas-drawn in
 * pointStyles.ts; this only mirrors them.
 */
export const MarkerIcon: React.FC<{ kind: MarkerKind; size?: number }> = ({
  kind,
  size = 18,
}) => {
  const outer = size + 11;
  const inner = size + 5;
  return (
    <span
      aria-hidden="true"
      className="relative inline-block shrink-0"
      style={{ width: outer, height: outer }}
    >
      <span
        className="absolute top-0 left-0 rounded-full border border-black"
        style={{ width: outer, height: outer, background: markerFill[kind] }}
      />
      <span
        className="absolute rounded-full"
        style={{
          left: 3,
          top: 3,
          width: inner,
          height: inner,
          background: "var(--marker-outline)",
        }}
      />
      {kind === "flock" ? (
        <span
          className="absolute z-[2] flex items-center justify-center"
          style={{ left: 3, top: 3, width: inner, height: inner }}
        >
          <Cctv size={size - 4} color="white" strokeWidth={2} />
        </span>
      ) : (
        <img
          src={
            kind === "abduction"
              ? "/map-icons/cuff-icon.png"
              : kind === "sighting"
                ? "/map-icons/eye2-icon.png"
                : "/map-icons/landmark-icon.svg"
          }
          alt=""
          className="absolute z-[2] object-contain"
          style={
            kind === "poi"
              ? { left: 7, top: 6, width: size - 3, height: size - 3 }
              : { left: 4, top: 4, width: size + 3, height: size + 3 }
          }
        />
      )}
    </span>
  );
};

const KINDS: MarkerKind[] = ["abduction", "sighting", "poi", "flock"];

// Desktop: a single row pinned to the bottom-left of the map, clear of the
// sidebar (its left edge follows --sidebar-w when the sidebar is open).
// Below 1025px: a "Key" pill in the top-left corner (Figma "Updated mobile")
// showing just the four markers; tapping it lists what each one means.
const Legend: React.FC<{ sidebarOpen?: boolean }> = ({ sidebarOpen = true }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div
        className={`absolute bottom-4 z-200 flex items-center gap-4 rounded-full bg-white/97 px-4 py-1.5 text-sm text-fg shadow-[0_2px_8px_rgba(0,0,0,0.15)] transition-[left] duration-300 max-lg:hidden ${
          sidebarOpen ? "left-[calc(var(--sidebar-w)+1rem)]" : "left-4"
        }`}
      >
        {KINDS.map((kind) => (
          <div key={kind} className="flex items-center gap-2 leading-tight">
            <MarkerIcon kind={kind} size={14} />
            {markerLabel[kind]}
          </div>
        ))}
      </div>

      <div className="absolute top-3 left-3 z-200 flex flex-col items-start gap-1.5 lg:hidden">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label="Map key"
          className="flex cursor-pointer items-center gap-1 rounded-full border border-surface-muted bg-white px-2.5 py-1.5 text-sm font-semibold text-fg shadow-[0_2px_8px_rgba(0,0,0,0.15)] hover:bg-surface-subtle"
        >
          {KINDS.map((kind) => (
            <MarkerIcon key={kind} kind={kind} size={10} />
          ))}
          <span className="ml-1">Key</span>
          <ChevronDown size={14} className={`transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {open && (
          <div className="flex flex-col gap-1.5 rounded-xl border border-surface-muted bg-white px-3 py-2.5 text-sm text-fg shadow-[0_2px_8px_rgba(0,0,0,0.15)]">
            {KINDS.map((kind) => (
              <div key={kind} className="flex items-center gap-2 leading-tight">
                <MarkerIcon kind={kind} size={14} />
                {markerLabel[kind]}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
};

export default Legend;
