"use client";

import React, { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { TabType } from "@/types/data";
import { LOCATION_OPTIONS } from "@/constants/incident";

const filterLabel = "text-xs font-bold text-fg";
const filterInput =
  "box-border w-full rounded-lg border border-line/50 bg-white px-3 py-2 text-[0.9em] text-fg focus:border-brand-primary focus:shadow-[0_0_0_2px_rgba(81,31,114,0.1)] focus:outline-none";
const clearButton =
  "h-fit cursor-pointer self-end border-none bg-transparent px-1 py-2 text-[0.85em] font-semibold text-link underline hover:bg-transparent max-md:self-start";
const panel =
  "mb-4 flex flex-wrap items-end gap-4 rounded-xl bg-surface-subtle p-4 max-md:flex-col max-md:items-stretch max-md:gap-3 max-md:p-3";

interface ReportsFilters {
  filterText: string;
  setFilterText: (value: string) => void;
  filterDateStart: string;
  setFilterDateStart: (value: string) => void;
  filterDateEnd: string;
  setFilterDateEnd: (value: string) => void;
  filterActivity: string;
  setFilterActivity: (value: string) => void;
  filterLocation: string;
  setFilterLocation: (value: string) => void;
  filterCity: string;
  setFilterCity: (value: string) => void;
}

interface SimpleFilters {
  searchText: string;
  setSearchText: (value: string) => void;
}

interface DataFiltersProps {
  activeTab: TabType;
  reportsFilters: ReportsFilters;
  poiFilters: SimpleFilters;
  flockFilters: SimpleFilters;
  townFilters: SimpleFilters;
  onClearFilters: () => void;
}

const SearchOnly: React.FC<{
  filters: SimpleFilters;
  placeholder: string;
  onClear: () => void;
}> = ({ filters, placeholder, onClear }) => (
  <div className={panel}>
    <label className="flex w-80 flex-col gap-1 max-md:w-full">
      <span className={filterLabel}>Search</span>
      <input
        type="text"
        className={filterInput}
        placeholder={placeholder}
        value={filters.searchText}
        onChange={(e) => filters.setSearchText(e.target.value)}
      />
    </label>
    {filters.searchText && (
      <button className={clearButton} onClick={onClear} type="button">
        Clear
      </button>
    )}
  </div>
);

const DataFilters: React.FC<DataFiltersProps> = ({
  activeTab,
  reportsFilters,
  poiFilters,
  flockFilters,
  onClearFilters,
}) => {
  // Phones only: whether the fields past the search box are showing.
  const [moreOpen, setMoreOpen] = useState(false);

  if (activeTab === "logs") return null;

  if (activeTab === "reports") {
    const f = reportsFilters;
    const anySet =
      f.filterText || f.filterActivity || f.filterLocation || f.filterDateStart || f.filterDateEnd;
    const extraCount = [f.filterActivity, f.filterLocation, f.filterDateStart || f.filterDateEnd].filter(
      Boolean,
    ).length;
    // Hidden on phones until "Filters" is tapped (Figma "Updated mobile").
    const extra = moreOpen ? "" : "max-md:hidden";
    return (
      <div className={`${panel} max-md:bg-transparent max-md:p-0!`}>
        <div className="flex items-center gap-2 md:hidden">
          <input
            type="text"
            aria-label="Search description or city"
            className={`${filterInput} rounded-full`}
            placeholder="Search description or city"
            value={f.filterText}
            onChange={(e) => f.setFilterText(e.target.value)}
          />
          <button
            type="button"
            onClick={() => setMoreOpen((o) => !o)}
            aria-expanded={moreOpen}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border-[1.5px] border-brand-primary bg-white px-3.5 py-2 text-sm font-bold text-brand-primary hover:bg-brand-primary-light"
          >
            <SlidersHorizontal size={14} aria-hidden="true" /> Filters
            {extraCount > 0 && (
              <span className="flex size-5 items-center justify-center rounded-full bg-brand-primary text-[0.7rem] text-white">
                {extraCount}
              </span>
            )}
          </button>
        </div>
        {/* One box for both: the page matches it against description and city. */}
        <label className="flex min-w-56 flex-[2_1_14rem] flex-col gap-1 max-md:hidden">
          <span className={filterLabel}>Search</span>
          <input
            type="text"
            className={filterInput}
            placeholder="Description or city"
            value={f.filterText}
            onChange={(e) => f.setFilterText(e.target.value)}
          />
        </label>
        <label className={`flex min-w-36 flex-[1_1_9rem] flex-col gap-1 ${extra}`}>
          <span className={filterLabel}>Incident type</span>
          <select
            className={filterInput}
            value={f.filterActivity}
            onChange={(e) => f.setFilterActivity(e.target.value)}
          >
            <option value="">All</option>
            <option value="Sighting">Sighting</option>
            <option value="Abduction">Abduction</option>
          </select>
        </label>
        <label className={`flex min-w-36 flex-[1_1_9rem] flex-col gap-1 ${extra}`}>
          <span className={filterLabel}>Location type</span>
          <select
            className={filterInput}
            value={f.filterLocation}
            onChange={(e) => f.setFilterLocation(e.target.value)}
          >
            <option value="">All</option>
            {LOCATION_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <div className={`flex flex-[2_1_18rem] flex-col gap-1 ${extra}`}>
          <span className={filterLabel}>Date range</span>
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Date from"
              className={filterInput}
              value={f.filterDateStart}
              onChange={(e) => f.setFilterDateStart(e.target.value)}
            />
            <span className="text-fg-muted">–</span>
            <input
              type="date"
              aria-label="Date to"
              className={filterInput}
              value={f.filterDateEnd}
              onChange={(e) => f.setFilterDateEnd(e.target.value)}
            />
          </div>
        </div>
        {anySet && (
          <button className={clearButton} onClick={onClearFilters} type="button">
            Clear filters
          </button>
        )}
      </div>
    );
  }

  if (activeTab === "poi") {
    return (
      <SearchOnly filters={poiFilters} placeholder="Name or address" onClear={onClearFilters} />
    );
  }

  if (activeTab === "flock") {
    return (
      <SearchOnly
        filters={flockFilters}
        placeholder="Manufacturer or operator"
        onClear={onClearFilters}
      />
    );
  }

  // Deportation Statistics renders its own search row beside the town count
  // (see the data page), per the Figma layout.
  return null;
};

export default DataFilters;
