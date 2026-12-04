"use client";

import React, { useState } from "react";
import { DuplicateGroup } from "@/types/data";
import ReportVisibilityToggle from "./ReportVisibilityToggle";

const emptyState = "py-2 text-[0.9em] text-fg-muted";
const groupTable =
  "w-full border-collapse text-[13px] [&_tbody_td]:border-b [&_tbody_td]:border-surface-muted [&_tbody_td]:px-2.5 [&_tbody_td]:py-1.5 [&_tbody_td]:align-top [&_tbody_td]:text-fg [&_thead_th]:border-b [&_thead_th]:border-surface-muted [&_thead_th]:px-2.5 [&_thead_th]:py-1.5 [&_thead_th]:text-left [&_thead_th]:font-semibold [&_thead_th]:whitespace-nowrap [&_thead_th]:text-fg-muted";

interface Props {
  exactGroups: DuplicateGroup[];
  relatedGroups: DuplicateGroup[];
  loading: boolean;
  onVisibilityChanged: (id: number, hidden: boolean) => void;
}

function ExactDuplicateGroup({
  group,
  onVisibilityChanged,
}: {
  group: DuplicateGroup;
  onVisibilityChanged: (id: number, hidden: boolean) => void;
}) {
  const [keeperId, setKeeperId] = useState(group.suggestedKeeperId ?? group.reports[0].id);
  const [hiding, setHiding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleHideOthers = async () => {
    setHiding(true);
    setError(null);
    const toHide = group.reports.filter((r) => r.id !== keeperId);
    try {
      for (const report of toHide) {
        const res = await fetch(`/api/reports/${report.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hidden: true,
            reason: `Exact duplicate of report ${keeperId}`,
          }),
        });
        if (!res.ok) throw new Error(`Failed to hide report ${report.id}`);
        onVisibilityChanged(report.id, true);
      }
    } catch {
      setError("Some reports could not be hidden — please retry.");
    } finally {
      setHiding(false);
    }
  };

  return (
    <div className="mb-3 rounded-md border border-surface-muted bg-white px-3 py-2.5">
      <table className={groupTable}>
        <thead>
          <tr>
            <th>Keep</th>
            <th>Date</th>
            <th>City</th>
            <th>Activity</th>
            <th>Description</th>
          </tr>
        </thead>
        <tbody>
          {group.reports.map((r) => (
            <tr key={r.id}>
              <td>
                <input
                  type="radio"
                  name={group.key}
                  checked={keeperId === r.id}
                  onChange={() => setKeeperId(r.id)}
                  disabled={hiding}
                />
              </td>
              <td>{r.Date}</td>
              <td>{r.City ?? "—"}</td>
              <td>{r.Activity}</td>
              <td>{r.Description ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {error && <p className="mt-1.5 mb-0 text-[0.82em] font-semibold text-[#dc2626]">{error}</p>}
      <button
        className="mt-2.5 cursor-pointer rounded border border-[#dc2626] bg-white px-3.5 py-1.5 text-[0.85em] font-semibold text-[#dc2626] transition-colors duration-150 hover:bg-button-hover hover:enabled:bg-[#fee2e2] disabled:cursor-not-allowed disabled:opacity-55"
        onClick={handleHideOthers}
        disabled={hiding}
        type="button"
      >
        {hiding ? "Hiding…" : "Hide the rest, keep selected"}
      </button>
    </div>
  );
}

function RelatedGroup({
  group,
  onVisibilityChanged,
}: {
  group: DuplicateGroup;
  onVisibilityChanged: (id: number, hidden: boolean) => void;
}) {
  return (
    <div className="mb-3 rounded-md border border-surface-muted bg-white px-3 py-2.5">
      <table className={groupTable}>
        <thead>
          <tr>
            <th>Date</th>
            <th>City</th>
            <th>Activity</th>
            <th>Description</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {group.reports.map((r) => (
            <tr key={r.id}>
              <td>{r.Date}</td>
              <td>{r.City ?? "—"}</td>
              <td>{r.Activity}</td>
              <td>{r.Description ?? "—"}</td>
              <td>
                <ReportVisibilityToggle report={r} onChanged={onVisibilityChanged} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function DuplicatesReviewPanel({
  exactGroups,
  relatedGroups,
  loading,
  onVisibilityChanged,
}: Props) {
  if (loading) {
    return <p className={emptyState}>Loading duplicate reports…</p>;
  }

  return (
    <div>
      <section className="mb-7">
        <h2 className="mt-0 mb-1 text-[1.05em] font-semibold text-fg">Exact duplicates</h2>
        <p className="mt-0 mb-3 max-w-180 text-[0.85em] text-fg-muted">
          Same date, location, activity, and description — almost always accidental
          (double-submit, re-uploaded CSV). A keeper is pre-selected; review and hide the rest.
          Hidden reports stay in the database and can be restored from the Reports tab.
        </p>
        {exactGroups.length > 0 ? (
          exactGroups.map((group) => (
            <ExactDuplicateGroup
              key={group.key}
              group={group}
              onVisibilityChanged={onVisibilityChanged}
            />
          ))
        ) : (
          <p className={emptyState}>No exact duplicates found.</p>
        )}
      </section>

      <section className="mb-7">
        <h2 className="mt-0 mb-1 text-[1.05em] font-semibold text-fg">Related reports</h2>
        <p className="mt-0 mb-3 max-w-180 text-[0.85em] text-fg-muted">
          Same date and nearby location, but not identical — may be separate witnesses of the
          same event. Nothing is pre-selected; only hide a row if you&apos;ve confirmed it&apos;s
          a true duplicate.
        </p>
        {relatedGroups.length > 0 ? (
          relatedGroups.map((group) => (
            <RelatedGroup
              key={group.key}
              group={group}
              onVisibilityChanged={onVisibilityChanged}
            />
          ))
        ) : (
          <p className={emptyState}>No related-report groups found.</p>
        )}
      </section>
    </div>
  );
}
