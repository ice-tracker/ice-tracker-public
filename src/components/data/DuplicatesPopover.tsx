"use client";

import React, { useState, useRef, useEffect } from "react";
import { Info } from "lucide-react";
import { PointData } from "@/types/data";

// Cells are plain <th>/<td>, styled from the table. The description (last)
// column wraps; the others stay on one line.
const miniTable =
  "w-full border-collapse text-[12.5px] [&_td]:max-w-55 [&_td]:px-3 [&_td]:py-1.75 [&_td]:align-top [&_td]:text-fg [&_td:last-child]:whitespace-normal [&_td:last-child]:[word-break:break-word] [&_td:not(:last-child)]:whitespace-nowrap [&_tbody_tr:hover_td]:bg-surface-subtle [&_tbody_tr:not(:last-child)_td]:border-b [&_tbody_tr:not(:last-child)_td]:border-surface-muted [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:border-b [&_thead_th]:border-surface-muted [&_thead_th]:bg-surface-subtle [&_thead_th]:px-3 [&_thead_th]:py-1.75 [&_thead_th]:text-left [&_thead_th]:font-semibold [&_thead_th]:whitespace-nowrap [&_thead_th]:text-fg-muted";

interface DuplicatesPopoverProps {
  currentRow: PointData;
  allReports: PointData[];
}

export default function DuplicatesPopover({ currentRow, allReports }: DuplicatesPopoverProps) {
  const [open, setOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const duplicates = allReports.filter(
    (r) =>
      r.RelReportID != null &&
      currentRow.RelReportID != null &&
      r.RelReportID === currentRow.RelReportID &&
      r.id !== currentRow.id
  );

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  if (duplicates.length === 0) return null;

  const POPOVER_HEIGHT = 320; // approximate max height of the popover

  const handleOpen = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (open) {
      setOpen(false);
      return;
    }
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const flipUp = spaceBelow < POPOVER_HEIGHT;

      setPopoverPos({
        top: flipUp
          ? rect.top + window.scrollY - POPOVER_HEIGHT - 6
          : rect.bottom + window.scrollY + 6,
        left: rect.right + window.scrollX,
      });
    }
    setOpen(true);
  };

  return (
    <div className="relative inline-flex items-center">
      <button
        ref={buttonRef}
        className="inline-flex cursor-pointer items-center gap-1 rounded border-none bg-transparent px-1.25 py-0.75 text-brand-primary transition-[background] duration-150 hover:bg-brand-primary/10"
        onClick={handleOpen}
        title={`${duplicates.length} related report${duplicates.length > 1 ? "s" : ""}`}
        type="button"
      >
        <Info size={15} strokeWidth={2} />
        <span className="min-w-4 rounded-[10px] bg-brand-primary px-1.25 text-center text-[11px] leading-4 font-semibold text-white">{duplicates.length}</span>
      </button>

      {open && popoverPos && (
        <div
          ref={popoverRef}
          className="z-[9999] max-w-170 min-w-120 rounded-lg border border-surface-muted bg-white shadow-[0_4px_20px_rgba(0,0,0,0.13)]"
          style={{
            position: "fixed",
            top: popoverPos.top,
            // anchor right edge to button's right edge
            left: popoverPos.left,
            transform: "translateX(-100%)",
          }}
        >
          <div className="flex items-center justify-between border-b border-surface-muted px-3.5 py-2.5 text-[13px] font-semibold text-fg">
            <span>Potential Related Reports ({duplicates.length})</span>
            <button className="cursor-pointer border-none bg-transparent px-0.5 py-0 text-lg leading-none text-fg-muted hover:bg-button-hover hover:text-fg" onClick={() => setOpen(false)} type="button">
              ×
            </button>
          </div>
          <div className="max-h-65 overflow-x-auto overflow-y-auto">
            <table className={miniTable}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>City</th>
                  <th>Activity</th>
                  <th>Description</th>
                </tr>
              </thead>
              <tbody>
                {duplicates.map((r) => (
                  <tr key={r.id}>
                    <td>{r.Date}</td>
                    <td>{r.City ?? "—"}</td>
                    <td>{r.Activity}</td>
                    <td>{r.Description ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
