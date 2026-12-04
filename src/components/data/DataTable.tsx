"use client";

import React, { useState, useMemo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const messageContainer = "flex min-h-50 items-center justify-center text-fg-muted";
const tableHeader =
  "px-4 py-3.5 text-left text-[0.85em] font-bold whitespace-nowrap text-white max-md:px-1.5 max-md:py-2";
const tableRow =
  "border-b border-surface-muted last:border-b-0 even:bg-surface-subtle hover:bg-brand-primary-light";
// Truncated to one line; hovering a cell unwraps it.
const tableCell =
  "max-w-75 overflow-hidden px-4 py-3 text-ellipsis whitespace-nowrap text-fg hover:break-words hover:whitespace-normal max-md:max-w-37.5 max-md:px-1.5 max-md:py-2";
const pageButton =
  "flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-md border border-surface-muted bg-white px-2 text-sm font-semibold text-fg hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-40";

// Page numbers to show: first, last, and the current page's neighbours, with
// null marking a gap.
function pageList(current: number, total: number): (number | null)[] {
  const pages = new Set([1, total, current - 1, current, current + 1]);
  if (current <= 3) [2, 3].forEach((p) => pages.add(p));
  if (current >= total - 2) [total - 1, total - 2].forEach((p) => pages.add(p));
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push(null);
    out.push(p);
  });
  return out;
}

interface Column<T> {
  key: keyof T | string;
  header: string;
  sortable?: boolean;
  render?: (value: any, row: T) => React.ReactNode;
  /** Leave this column out of the table at phone width (<= 768px). */
  mobileHidden?: boolean;
}

export interface MobileSortOption {
  label: string;
  key: string;
  dir: "asc" | "desc";
}

interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  loading: boolean;
  defaultSortKey?: string;
  defaultSortDirection?: "asc" | "desc";
  /** Extra class for a row, e.g. to grey out reports hidden from the public site. */
  rowClassName?: (row: T) => string | undefined;
  /** Rows per page. Defaults to 10, per the Figma data table. */
  pageSize?: number;
  /** Changing this goes back to page 1. The Data page passes its filter values. */
  resetPageKey?: string;
  /** At phone width, render each row as this card instead of a table row,
   *  with "Load more" in place of page numbers (Figma "Updated mobile"). */
  mobileCard?: (row: T) => React.ReactNode;
  /** The "Sort:" choices shown above the cards; the table's own header
   *  sorting is not reachable once it is replaced by cards. */
  mobileSortOptions?: MobileSortOption[];
  /** Label for the "Load more …" button, e.g. "reports". */
  itemLabel?: string;
}

type SortDirection = "asc" | "desc" | null;

function DataTable<T extends Record<string, any>>({
  columns,
  data,
  loading,
  defaultSortKey,
  defaultSortDirection,
  rowClassName,
  pageSize = 10,
  resetPageKey = "",
  mobileCard,
  mobileSortOptions,
  itemLabel = "results",
}: DataTableProps<T>) {
  // Back to page 1 when resetPageKey changes (a new search). Not tied to `data`:
  // hiding a report builds a new `data` array, and that should not send an
  // admin back to page 1 in the middle of a review. A tab switch remounts the
  // table (key={activeTab} on the Data page). Reset during render, the way
  // React documents it, rather than in an effect.
  const [page, setPage] = useState(1);
  const [pageKey, setPageKey] = useState(resetPageKey);
  if (pageKey !== resetPageKey) {
    setPageKey(resetPageKey);
    setPage(1);
  }
  const [sortKey, setSortKey] = useState<string | null>(defaultSortKey || null);
  const [sortDirection, setSortDirection] = useState<SortDirection>(defaultSortDirection || null);

  const handleSort = (key: string, sortable?: boolean) => {
    if (!sortable) return;
    setPage(1);

    if (sortKey === key) {
      if (sortDirection === "asc") {
        setSortDirection("desc");
      } else if (sortDirection === "desc") {
        setSortKey(null);
        setSortDirection(null);
      } else {
        setSortDirection("asc");
      }
    } else {
      setSortKey(key);
      setSortDirection("asc");
    }
  };

  const sortedData = useMemo(() => {
    if (!sortKey || !sortDirection) return data;

    return [...data].sort((a, b) => {
      const aValue = a[sortKey];
      const bValue = b[sortKey];

      if (aValue === null || aValue === undefined) return 1;
      if (bValue === null || bValue === undefined) return -1;

      if (typeof aValue === "number" && typeof bValue === "number") {
        return sortDirection === "asc" ? aValue - bValue : bValue - aValue;
      }

      // Check if values are dates in MM/DD/YYYY format
      const datePattern = /^\d{1,2}\/\d{1,2}\/\d{4}$/;
      const aStr = String(aValue);
      const bStr = String(bValue);

      if (datePattern.test(aStr) && datePattern.test(bStr)) {
        // Parse MM/DD/YYYY dates
        const parseDate = (dateStr: string) => {
          const [month, day, year] = dateStr.split("/").map(Number);
          return new Date(year, month - 1, day).getTime();
        };

        const aTime = parseDate(aStr);
        const bTime = parseDate(bStr);

        return sortDirection === "asc" ? aTime - bTime : bTime - aTime;
      }

      // String comparison for non-dates
      const aStrLower = aStr.toLowerCase();
      const bStrLower = bStr.toLowerCase();

      if (sortDirection === "asc") {
        return aStrLower.localeCompare(bStrLower);
      } else {
        return bStrLower.localeCompare(aStrLower);
      }
    });
  }, [data, sortKey, sortDirection]);

  const pageCount = Math.max(1, Math.ceil(sortedData.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageRows = sortedData.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  // Cards accumulate instead of paging: "Load more" just raises the count.
  // Reuses the page number, so it resets on the same changes the page does.
  const cardRows = sortedData.slice(0, currentPage * pageSize);
  const currentMobileSort =
    mobileSortOptions?.find((o) => o.key === sortKey && o.dir === sortDirection) ??
    mobileSortOptions?.[0];

  const getSortIndicator = (key: string, sortable?: boolean) => {
    if (!sortable) return null;
    if (sortKey !== key) return <span className="ml-1.5 text-[0.8em] opacity-80">⇅</span>;
    if (sortDirection === "asc") return <span className="ml-1.5 text-[0.8em] opacity-80">↑</span>;
    if (sortDirection === "desc") return <span className="ml-1.5 text-[0.8em] opacity-80">↓</span>;
    return <span className="ml-1.5 text-[0.8em] opacity-80">⇅</span>;
  };

  if (loading) {
    return (
      <div className={messageContainer}>
        <p>Loading data...</p>
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <div className={messageContainer}>
        <p>No data available</p>
      </div>
    );
  }

  const mobileHiddenClass = (col: Column<T>) => (col.mobileHidden ? "max-md:hidden" : "");

  return (
    <div>
    {mobileSortOptions && mobileSortOptions.length > 0 && (
      <div className="md:hidden">
        <label className="mb-3 flex items-center gap-1 text-sm text-fg-muted">
          Sort:
          <select
            value={currentMobileSort ? `${currentMobileSort.key}:${currentMobileSort.dir}` : ""}
            onChange={(e) => {
              const [key, dir] = e.target.value.split(":");
              setSortKey(key);
              setSortDirection(dir as "asc" | "desc");
              setPage(1);
            }}
            className="cursor-pointer border-none bg-transparent p-0 text-sm font-semibold text-brand-primary"
          >
            {mobileSortOptions.map((o) => (
              <option key={`${o.key}:${o.dir}`} value={`${o.key}:${o.dir}`}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    )}
    {mobileCard && (
      <div className="md:hidden">
        <div className="flex flex-col gap-3">
          {cardRows.map((row, i) => (
            <React.Fragment key={i}>{mobileCard(row)}</React.Fragment>
          ))}
        </div>
        {cardRows.length < sortedData.length && (
          <button
            type="button"
            onClick={() => setPage(currentPage + 1)}
            className="mt-4 w-full cursor-pointer rounded-lg bg-brand-primary-light py-3 text-sm font-bold text-brand-primary hover:bg-surface-muted"
          >
            Load more {itemLabel}
          </button>
        )}
        <p className="mt-3 text-center text-xs text-fg-muted">
          Showing {cardRows.length} of {sortedData.length}
        </p>
      </div>
    )}
    <div className={mobileCard ? "max-md:hidden" : ""}>
    <div className="overflow-x-auto rounded-xl border border-surface-muted shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
      <table className="w-full border-collapse text-[0.9em] max-md:text-[0.8em]">
        <thead className="sticky top-0 z-10 bg-brand-primary">
          <tr>
            {columns.map((col) => (
              <th
                key={String(col.key)}
                className={`${tableHeader} ${mobileHiddenClass(col)} ${col.sortable ? "cursor-pointer select-none hover:bg-brand-primary-hover" : ""}`}
                onClick={() => handleSort(String(col.key), col.sortable)}
              >
                {col.header}
                {getSortIndicator(String(col.key), col.sortable)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {pageRows.map((row, rowIndex) => (
            <tr
              key={rowIndex}
              className={`${tableRow} ${rowClassName?.(row) ?? ""}`.trim()}
            >
              {columns.map((col) => (
                <td key={String(col.key)} className={`${tableCell} ${mobileHiddenClass(col)}`}>
                  {col.render
                    ? col.render(row[String(col.key)], row)
                    : row[String(col.key)] ?? "-"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <div className="mt-4 flex items-center justify-between gap-3 text-sm text-fg-muted max-md:flex-col">
      <span>
        Showing {(currentPage - 1) * pageSize + 1}–
        {Math.min(currentPage * pageSize, sortedData.length)} of {sortedData.length}
      </span>
      {pageCount > 1 && (
        <nav className="flex items-center gap-1.5" aria-label="Pagination">
          <button
            type="button"
            className={pageButton}
            disabled={currentPage === 1}
            onClick={() => setPage(currentPage - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft size={15} />
          </button>
          {pageList(currentPage, pageCount).map((p, i) =>
            p === null ? (
              <span key={`gap-${i}`} className="px-1">
                &hellip;
              </span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => setPage(p)}
                aria-current={p === currentPage ? "page" : undefined}
                className={
                  p === currentPage
                    ? `${pageButton} border-brand-primary bg-brand-primary text-white hover:bg-brand-primary-hover`
                    : pageButton
                }
              >
                {p}
              </button>
            ),
          )}
          <button
            type="button"
            className={pageButton}
            disabled={currentPage === pageCount}
            onClick={() => setPage(currentPage + 1)}
            aria-label="Next page"
          >
            <ChevronRight size={15} />
          </button>
        </nav>
      )}
    </div>
    </div>
    </div>
  );
}

export default DataTable;
