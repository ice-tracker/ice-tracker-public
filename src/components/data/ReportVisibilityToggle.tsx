"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Eye, EyeOff } from "lucide-react";
import { PointData } from "@/types/data";

const toggleButton =
  "inline-flex cursor-pointer items-center justify-center rounded border-none bg-transparent p-1 transition-[opacity,background-color] duration-150 hover:opacity-100";
// Paragraphs in the body get these defaults; the ! on the note, report-info
// and error paragraphs is what lets them override the descendant rule.
const modalBody =
  "px-4 pt-4 pb-2 [&_p]:mt-0 [&_p]:mb-2.5 [&_p]:text-[0.9em] [&_p]:text-fg-muted";
const noteText = "mt-1.5! text-[0.82em]! text-[#9ca3af]!";

interface Props {
  report: PointData;
  onChanged: (id: number, hidden: boolean) => void;
}

// Admin control for a single report's visibility. Replaces the old delete
// button: nothing is removed from the database, it is flipped out of every
// public read instead (see PATCH /api/reports/[id]).
export default function ReportVisibilityToggle({ report, onChanged }: Props) {
  const isHidden = !!report.Hidden;
  const nextHidden = !isHidden;

  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const closeIfIdle = () => {
    if (loading) return;
    setOpen(false);
    setError(null);
    setReason("");
  };

  const handleConfirm = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/reports/${report.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hidden: nextHidden, reason: reason.trim() || undefined }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Update failed");
        setLoading(false);
        return;
      }
      setOpen(false);
      setReason("");
      setLoading(false);
      onChanged(report.id, nextHidden);
    } catch {
      setError("Network error — please try again");
      setLoading(false);
    }
  };

  // The modal is portalled to <body> rather than left in the table cell. As a
  // descendant of a <tr> it was at the mercy of any stacking context on the row
  // — which is exactly what broke unhiding — and a dialog has no reason to be
  // scoped to the cell that opened it.
  const modal = (
    <div className="fixed inset-0 z-[100001] flex items-center justify-center bg-black/40" onClick={closeIfIdle}>
      <div className="w-[90vw] max-w-105 rounded-md border border-line bg-white p-0 shadow-[0_8px_32px_rgba(0,0,0,0.2)]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-surface-muted px-4 py-3">
          <span className="text-[0.95em] font-semibold text-fg">
            {nextHidden ? "Hide Report" : "Restore Report"}
          </span>
          <button
            className="cursor-pointer border-none bg-transparent text-lg leading-none text-fg-muted opacity-70 transition-opacity duration-150 hover:bg-button-hover hover:enabled:opacity-100 disabled:cursor-not-allowed"
            onClick={closeIfIdle}
            disabled={loading}
            type="button"
          >
            ×
          </button>
        </div>

        <div className={modalBody}>
          <p>
            {nextHidden
              ? "Hide this report from the public site?"
              : "Make this report public again?"}
          </p>
          <p className="rounded border border-surface-muted bg-surface-subtle px-2.5 py-2 text-[0.85em]! text-fg-muted!">
            <strong>{report.Date}</strong> — {report.Activity} at {report.Location}
            {report.City ? `, ${report.City}` : ""}
          </p>
          <p className={noteText}>
            {nextHidden
              ? "It stays in the database and in this table, but disappears from the map, the public data table, the CSV export, and every area total. Nothing else changes and you can restore it at any time."
              : "It will show up on the map, in the public data table, in the CSV export, and in area totals again."}
          </p>

          <label className="mb-1 block text-[0.82em] text-fg-muted" htmlFor={`vis-reason-${report.id}`}>
            Reason (optional)
          </label>
          <textarea
            id={`vis-reason-${report.id}`}
            className="box-border w-full resize-y rounded border border-line px-2 py-1.5 text-[0.85em] text-fg-muted focus:border-brand-primary focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-subtle"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={nextHidden ? "e.g. duplicate of #1234" : "e.g. verified, re-publishing"}
            rows={2}
            maxLength={500}
            disabled={loading}
          />
          <p className={noteText}>Recorded in the audit log.</p>

          {error && <p className="mt-1! text-[0.85em]! font-semibold text-[#dc2626]!">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 border-t border-surface-muted px-4 py-3">
          <button
            className="cursor-pointer rounded border border-line bg-white px-4.5 py-1.5 text-[0.85em] text-fg-muted transition-colors duration-150 hover:bg-button-hover hover:enabled:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-50"
            onClick={closeIfIdle}
            disabled={loading}
            type="button"
          >
            Cancel
          </button>
          <button
            className="cursor-pointer rounded border-none bg-brand-primary px-4.5 py-1.5 text-[0.85em] font-semibold text-white transition-colors duration-150 hover:bg-button-hover hover:enabled:bg-brand-primary-hover disabled:cursor-not-allowed disabled:opacity-55"
            onClick={handleConfirm}
            disabled={loading}
            type="button"
          >
            {loading
              ? nextHidden
                ? "Hiding…"
                : "Restoring…"
              : nextHidden
                ? "Hide"
                : "Restore"}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <button
        className={`${toggleButton} ${isHidden ? "text-[#b45309] opacity-100 hover:bg-[#fef3c7]" : "text-brand-primary opacity-55 hover:bg-brand-primary-light"}`}
        onClick={() => setOpen(true)}
        type="button"
        title={
          isHidden
            ? "Hidden from the public site — click to restore"
            : "Visible on the public site — click to hide"
        }
      >
        {isHidden ? <EyeOff size={14} strokeWidth={2} /> : <Eye size={14} strokeWidth={2} />}
      </button>

      {open && typeof document !== "undefined" && createPortal(modal, document.body)}
    </>
  );
}
