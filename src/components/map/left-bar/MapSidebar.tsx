// The map's one panel, which swaps between the list, the filters, and the
// detail of whatever is selected (Figma "Updated desktop" / "Updated mobile").
//   variant "panel" (>= 1025px): a column down the left of the map.
//   variant "sheet" (< 1025px):  a bottom sheet above the hotline bar, with a
//     handle that collapses it to a peek; its filters open full screen, and
//     the layer + DDP toggles live there because there is no Map layers menu.
import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Info,
  Link2,
  Search,
  Shield,
  SlidersHorizontal,
  Table2,
  X,
} from "lucide-react";
import type {
  FlockCamera,
  PlaceOfInterest,
  PointData,
} from "@/components/map/MapSection";
import { MarkerIcon } from "@/components/map/Legend";
import { formatDate } from "@/lib/formatDate";
import {
  formatPerCapitaRate,
  MIN_POPULATION_FOR_RATE,
  perCapitaRate,
} from "@/lib/perCapita";
import {
  activityToIncidentType,
  INCIDENT_TYPES,
  type IncidentType,
} from "@/constants/incident";
import VerifiedBadge from "./VerifiedBadge";
import { LOCATION_OPTIONS } from "@/constants/incident";

type ListTab = "events" | "pois" | "flock";

export interface LuceAreaSummary {
  type: "town" | "county";
  name: string;
  reports: number;
  byActivity: Record<IncidentType, number>;
  abducted: number;
  poiCount: number;
  flockCameraCount: number;
}

// DDP numbers for the focused area, shown in the sidebar's area header
// (panel and sheet alike) behind a "LUCE reports | DDP stats" switch.
export interface DdpAreaSummary {
  name: string;
  arrests: number;
  detainers: number;
  population?: number;
}

export interface MapSidebarProps {
  variant: "panel" | "sheet";
  open: boolean;
  onToggleOpen: () => void;

  // Data
  filteredGroups: PointData[][];
  pois: PlaceOfInterest[];
  flockCameras: FlockCamera[];
  loading: boolean;
  loadingPOIs: boolean;
  loadingFlockCameras: boolean;

  // Selection
  currentEvent: PointData[] | null;
  setCurrentEvent: (e: PointData[] | null) => void;
  currentPOI: PlaceOfInterest | null;
  setCurrentPOI: (p: PlaceOfInterest | null) => void;
  currentFlockCamera: FlockCamera | null;
  setCurrentFlockCamera: (c: FlockCamera | null) => void;

  // Tabs / layers
  activeListTab: ListTab;
  setActiveListTab: (t: ListTab) => void;
  showReports: boolean;
  showPOIs: boolean;
  showFlockCameras: boolean;

  // Filters
  filterText: string;
  setFilterText: (v: string) => void;
  filterCity: string;
  setFilterCity: (v: string) => void;
  filterLocation: string;
  setFilterLocation: (v: string) => void;
  filterActivity: string;
  setFilterActivity: (v: string) => void;
  filterDateStart: string;
  setFilterDateStart: (v: string) => void;
  filterDateEnd: string;
  setFilterDateEnd: (v: string) => void;
  filterCounty: string;
  filterTown: string;
  onCountyChange: (v: string) => void;
  onTownChange: (v: string) => void;
  counties: string[];
  townOptions: string[];
  onClearAll: () => void;

  // Area
  luceAreaStats: LuceAreaSummary | null;
  /** Non-null only while Deportation Statistics is on and an area is focused. */
  ddpAreaStats?: DdpAreaSummary | null;
  ddpSourceNote?: React.ReactNode;
  showPerCapita?: boolean;
  onTogglePerCapita?: (on: boolean) => void;
  /** Which dataset the area header shows. Held by MapSection so the desktop
   *  Map layers toggle can switch to DDP when it turns DDP on. */
  areaView?: "luce" | "ddp";
  onAreaViewChange?: (view: "luce" | "ddp") => void;

  // Layers (only drawn in the sheet's filters; desktop has MapLayersControl)
  showTownStats: boolean;
  setShowTownStats: (on: boolean) => void;
  onToggleLayer: (layer: ListTab, on: boolean) => void;
}

function capFirst(str: string) {
  if (!str) return "";
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// Report.Date is M/D/YYYY.
function parseMDY(dateStr: string) {
  const [month, day, year] = (dateStr || "").split("/");
  return new Date(`${year}-${month}-${day}`);
}

function weekday(dateStr: string) {
  const d = parseMDY(dateStr);
  if (Number.isNaN(d.getTime())) return "";
  // parseMDY yields UTC midnight, so read it back in UTC too.
  return d.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
}

const kindFor = (activity: string) =>
  activityToIncidentType(activity) === INCIDENT_TYPES.ABDUCTION
    ? "abduction"
    : "sighting";

const hasLocation = (loc?: string) =>
  !!loc && loc.toLowerCase() !== "(empty)";

const titleCase = (s: string) =>
  s
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());

// ---------------------------------------------------------------- shared bits

const backLink =
  "inline-flex cursor-pointer items-center gap-1 border-none bg-transparent p-0 text-sm font-semibold text-brand-primary hover:bg-transparent hover:underline";

const sectionLabel =
  "text-[0.7rem] font-bold tracking-[0.08em] text-fg-muted uppercase";

const card =
  "relative box-border flex w-full cursor-pointer gap-3 rounded-xl border border-surface-muted bg-white p-3.5 text-left text-fg shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:border-brand-primary hover:bg-surface-subtle";

const outlineButton =
  "inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border-[1.5px] border-brand-primary bg-white px-3 py-2 text-sm font-semibold text-brand-primary hover:bg-brand-primary-light";

const field =
  "box-border w-full min-w-0 rounded-lg border border-line/50 bg-white px-3 py-2 text-sm text-fg focus:border-brand-primary focus:outline-none";

const CloseButton: React.FC<{ onClick: () => void; label?: string }> = ({
  onClick,
  label = "Close",
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border-none bg-surface-subtle p-0 text-fg hover:bg-surface-muted"
  >
    <X size={18} />
  </button>
);

// -------------------------------------------------------------------- views

const ReportCard: React.FC<{
  group: PointData[];
  selected?: boolean;
  onClick: () => void;
}> = ({ group, selected, onClick }) => {
  const r = group[0];
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${card} ${selected ? "border-2 border-brand-primary" : ""}`}
    >
      <MarkerIcon kind={kindFor(r.Activity)} size={14} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-lg leading-tight font-bold text-brand-primary">
            {capFirst(activityToIncidentType(r.Activity))}
          </span>
          <span className="shrink-0 text-xs text-fg-muted">
            {formatDate(r.Date)}
          </span>
        </div>
        {r.Verified && (
          <span>
            <VerifiedBadge />
          </span>
        )}
        {hasLocation(r.Location) && (
          <span className="text-sm font-bold">{capFirst(r.Location)}</span>
        )}
        {/* Town only - the precise address is never sent to the browser
            (see src/app/api/points/route.ts). */}
        {r.City && <span className="text-sm text-fg-muted">{titleCase(r.City)}, MA</span>}
      </div>
      {group.length > 1 && (
        <span
          className="absolute top-3 right-3 rounded-full bg-accent-orange px-2 text-xs font-bold text-white"
          title={`${group.length} related reports`}
        >
          {group.length}
        </span>
      )}
    </button>
  );
};

const Tile: React.FC<{ label: string; value: React.ReactNode; muted?: boolean }> = ({
  label,
  value,
  muted,
}) => (
  <div className="rounded-lg bg-surface-warm px-3 py-2.5">
    <div className="text-xs text-fg-muted">{label}</div>
    <div
      className={
        muted
          ? "text-sm text-fg-muted italic"
          : "text-xl leading-tight font-bold text-fg"
      }
    >
      {value}
    </div>
  </div>
);

const EventDetail: React.FC<{
  group: PointData[];
  backLabel: string;
  onBack: () => void;
  onNewer?: () => void;
  onOlder?: () => void;
  sheet?: boolean;
}> = ({ group, backLabel, onBack, onNewer, onOlder, sheet }) => {
  // Keyed by the group's first id in the parent, so idx starts at 0 for each
  // newly selected report.
  const [idx, setIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const r = group[idx] ?? group[0];

  const copyLink = () => {
    const link = `${window.location.origin}/?point=${r.id}`;
    navigator.clipboard.writeText(link).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {!sheet && (
        <button type="button" onClick={onBack} className={`${backLink} self-start`}>
          <ChevronLeft size={16} /> {backLabel}
        </button>
      )}

      <div className="flex items-start gap-3">
        <MarkerIcon kind={kindFor(r.Activity)} size={22} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="m-0 text-[1.75rem] leading-tight text-brand-primary">
            {capFirst(activityToIncidentType(r.Activity))}
          </h2>
          <span className="text-sm text-fg-muted">
            {[weekday(r.Date), formatDate(r.Date)].filter(Boolean).join(", ")}
          </span>
          {r.Verified && (
            <span>
              <VerifiedBadge />
            </span>
          )}
        </div>
        {sheet && <CloseButton onClick={onBack} />}
      </div>

      <hr className="m-0 border-0 border-t border-surface-muted" />

      <div className="flex flex-col gap-1">
        <span className={sectionLabel}>Location</span>
        <span className="font-bold text-fg">
          {hasLocation(r.Location) ? capFirst(r.Location) : "Location not provided"}
        </span>
        {r.City && <span className="text-sm text-fg">{titleCase(r.City)}, MA</span>}
      </div>

      {r.Sec && (
        <div className="group relative flex items-center gap-2 rounded-lg border-l-4 border-brand-primary bg-brand-primary-light px-3 py-2.5 text-sm text-brand-primary">
          <Shield size={16} strokeWidth={2.5} className="shrink-0" />
          <span className="flex-1 leading-snug font-medium">
            Location protected — coordinates anonymized
          </span>
          <span className="relative flex shrink-0 cursor-help items-center">
            <Info size={14} className="text-fg-muted" />
            <span className="pointer-events-none invisible absolute right-0 bottom-full z-10 w-64 -translate-y-2 rounded-md bg-fg p-3 text-left text-xs leading-normal font-normal text-white opacity-0 shadow-lg transition-opacity group-hover:visible group-hover:opacity-100">
              This report is from a sensitive location (home/workplace). The
              address is hidden and the map shows an approximate location within
              a {r.Radius?.toFixed(2) || "0.50"}-mile radius for privacy.
            </span>
          </span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <Tile label="City/Town" value={r.City ? titleCase(r.City) : "Not provided"} muted={!r.City} />
        <Tile
          label="# of Arrests"
          value={r.NumAbducted || "Not provided"}
          muted={!r.NumAbducted}
        />
        <Tile label="# of Agents" value={r.Agents || "Not provided"} muted={!r.Agents} />
        <Tile label="# of Vehicles" value={r.Cars || "Not provided"} muted={!r.Cars} />
      </div>

      <div className="flex flex-col gap-1">
        <span className={sectionLabel}>Description</span>
        <span className="text-sm break-words whitespace-pre-line text-fg">
          {r.Description || "Not provided"}
        </span>
      </div>

      {group.length > 1 && (
        <div className="flex items-center justify-between rounded-lg bg-surface-subtle px-3 py-1.5 text-sm text-brand-primary">
          <button
            type="button"
            className={backLink}
            disabled={idx === 0}
            onClick={() => setIdx((i) => Math.max(0, i - 1))}
            aria-label="Previous related report"
          >
            <ChevronLeft size={16} />
          </button>
          <span>
            Related report <b>{idx + 1}</b> of <b>{group.length}</b>
          </span>
          <button
            type="button"
            className={backLink}
            disabled={idx === group.length - 1}
            onClick={() => setIdx((i) => Math.min(group.length - 1, i + 1))}
            aria-label="Next related report"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}

      <div className={`flex gap-2.5 ${sheet ? "flex-col" : ""}`}>
        <button type="button" onClick={copyLink} className={outlineButton}>
          <Link2 size={15} />{" "}
          {copied ? "Copied!" : sheet ? "Copy link to this report" : "Copy link"}
        </button>
        <Link href="/data" className={`${outlineButton} whitespace-nowrap`}>
          <Table2 size={15} /> View in data table
        </Link>
      </div>

      <div className="flex justify-between">
        {onNewer ? (
          <button type="button" onClick={onNewer} className={backLink}>
            <ChevronLeft size={16} /> Newer report
          </button>
        ) : (
          <span />
        )}
        {onOlder && (
          <button type="button" onClick={onOlder} className={backLink}>
            Older report <ChevronRight size={16} />
          </button>
        )}
      </div>
    </div>
  );
};

const SimpleDetail: React.FC<{
  kind: "poi" | "flock";
  title: string;
  subtitle: string;
  rows: { label: string; value?: string }[];
  backLabel: string;
  onBack: () => void;
  sheet?: boolean;
}> = ({ kind, title, subtitle, rows, backLabel, onBack, sheet }) => (
  <div className="flex flex-col gap-4">
    {!sheet && (
      <button type="button" onClick={onBack} className={`${backLink} self-start`}>
        <ChevronLeft size={16} /> {backLabel}
      </button>
    )}
    <div className="flex items-start gap-3">
      <MarkerIcon kind={kind} size={22} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className="m-0 text-[1.5rem] leading-tight text-brand-primary">{title}</h2>
        <span className="text-sm text-fg-muted">{subtitle}</span>
      </div>
      {sheet && <CloseButton onClick={onBack} />}
    </div>
    <hr className="m-0 border-0 border-t border-surface-muted" />
    {rows.map((row) => (
      <div key={row.label} className="flex flex-col gap-1">
        <span className={sectionLabel}>{row.label}</span>
        <span className="text-sm break-words whitespace-pre-line text-fg">
          {row.value || "Not provided"}
        </span>
      </div>
    ))}
  </div>
);

// One collapsible filter section: title, a one-line summary of its current
// value, and the controls when open.
const FilterSection: React.FC<{
  title: string;
  summary: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}> = ({ title, summary, defaultOpen, children }) => {
  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <div className="border-b border-surface-muted py-3">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-start justify-between border-none bg-transparent p-0 text-left hover:bg-transparent"
      >
        <span className="flex flex-col">
          <span className="text-base font-bold text-brand-primary">{title}</span>
          <span className="text-xs text-fg-muted">{summary}</span>
        </span>
        <ChevronDown
          size={18}
          className={`mt-0.5 text-brand-primary transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && <div className="mt-3">{children}</div>}
    </div>
  );
};

// ------------------------------------------------------------------- sidebar

// The area header's DDP view: the same three-tile layout as the LUCE numbers,
// in the DDP yellow so the two datasets still read as different sources.
// Rates go through perCapitaRate()/formatPerCapitaRate() (src/lib/perCapita.ts)
// like the desktop card, and the raw count always stays beside the rate.
const DdpAreaTiles: React.FC<{
  stats: DdpAreaSummary;
  showPerCapita: boolean;
  onTogglePerCapita?: (on: boolean) => void;
}> = ({ stats, showPerCapita, onTogglePerCapita }) => {
  const hasPopulation = typeof stats.population === "number";
  const rate = (count: number) => {
    if (!showPerCapita || !hasPopulation) return null;
    const r = perCapitaRate(count, stats.population);
    return r === null ? "—" : `${formatPerCapitaRate(r)} per 100k`;
  };
  const tiles: [string, string, string | null][] = [
    ["Arrests", stats.arrests.toLocaleString(), rate(stats.arrests)],
    ["Detainers", stats.detainers.toLocaleString(), rate(stats.detainers)],
    ["Population", hasPopulation ? stats.population!.toLocaleString() : "—", null],
  ];
  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-3 gap-2">
        {tiles.map(([label, value, sub]) => (
          <div
            key={label}
            className="flex flex-col items-center rounded-lg bg-ddp px-1 py-2.5 text-fg"
          >
            <span
              className={`leading-tight font-bold ${
                label === "Population" ? "text-base" : "text-2xl"
              }`}
            >
              {value}
            </span>
            <span className="text-[0.7rem]">{label}</span>
            {sub && (
              <span
                className="text-[0.625rem] opacity-80"
                title={
                  sub === "—"
                    ? `Population under ${MIN_POPULATION_FOR_RATE.toLocaleString()} — too small for a meaningful rate`
                    : undefined
                }
              >
                {sub}
              </span>
            )}
          </div>
        ))}
      </div>
      {hasPopulation && onTogglePerCapita && (
        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-fg select-none">
          <input
            type="checkbox"
            className="m-0 size-3.5 cursor-pointer accent-brand-primary"
            checked={showPerCapita}
            onChange={(e) => onTogglePerCapita(e.target.checked)}
          />
          Show per capita
        </label>
      )}
    </div>
  );
};

// "LUCE reports | DDP stats" switch at the top of the area header, shown
// while Deportation Statistics is on.
const DatasetSwitch: React.FC<{
  showDdp: boolean;
  onChange: (view: "luce" | "ddp") => void;
}> = ({ showDdp, onChange }) => (
  <div
    className="mb-1 inline-flex gap-1 rounded-lg bg-brand-primary-light p-0.5"
    role="tablist"
    aria-label="Dataset"
  >
    {(
      [
        ["luce", "LUCE reports"],
        ["ddp", "DDP stats"],
      ] as const
    ).map(([key, label]) => {
      const on = (key === "ddp") === showDdp;
      return (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={on}
          onClick={() => onChange(key)}
          className={`cursor-pointer rounded-md border-none px-2.5 py-1 text-xs font-bold ${
            on
              ? key === "ddp"
                ? "bg-ddp text-fg hover:bg-ddp"
                : "bg-brand-primary text-white hover:bg-brand-primary-hover"
              : "bg-transparent text-brand-primary hover:bg-brand-primary/10"
          }`}
        >
          {label}
        </button>
      );
    })}
  </div>
);

// Collapsed "Sources & notes" for the DDP view: the per-capita caveat leads it
// while rates are shown.
const DdpSourcesToggle: React.FC<{
  showCaveat: boolean;
  children?: React.ReactNode;
}> = ({ showCaveat, children }) => (
  <details className="group text-xs text-fg-muted">
    <summary className="flex cursor-pointer list-none items-center gap-1 font-bold text-fg select-none [&::-webkit-details-marker]:hidden">
      Sources &amp; notes
      <span aria-hidden="true" className="transition-transform group-open:rotate-180">
        &#9662;
      </span>
    </summary>
    {showCaveat && (
      <p className="m-0 mt-1 leading-snug italic">
        Per 100,000 residents, over the dates selected. DDP logs an arrest where
        it happened and a detainer at the holding facility, so a town with an
        ICE office or detention facility counts people who live elsewhere and
        reads high.
      </p>
    )}
    <div className="mt-1 leading-snug">{children}</div>
  </details>
);

// The report list draws this many cards, then this many more per "Load more".
// Drawing every card at once is what made the sidebar slow as reports grew.
const LIST_PAGE_SIZE = 100;

const MapSidebar: React.FC<MapSidebarProps> = (props) => {
  const {
    variant,
    open,
    onToggleOpen,
    filteredGroups,
    pois,
    flockCameras,
    loading,
    loadingPOIs,
    loadingFlockCameras,
    currentEvent,
    setCurrentEvent,
    currentPOI,
    setCurrentPOI,
    currentFlockCamera,
    setCurrentFlockCamera,
    activeListTab,
    setActiveListTab,
    showReports,
    showPOIs,
    showFlockCameras,
    filterText,
    setFilterText,
    filterCity,
    setFilterCity,
    filterLocation,
    setFilterLocation,
    filterActivity,
    setFilterActivity,
    filterDateStart,
    setFilterDateStart,
    filterDateEnd,
    setFilterDateEnd,
    filterCounty,
    filterTown,
    onCountyChange,
    onTownChange,
    counties,
    townOptions,
    onClearAll,
    luceAreaStats,
    ddpAreaStats,
    ddpSourceNote,
    showPerCapita = false,
    onTogglePerCapita,
    areaView = "luce",
    onAreaViewChange,
    showTownStats,
    setShowTownStats,
    onToggleLayer,
  } = props;
  const sheet = variant === "sheet";

  // Which dataset the area header shows. Falls back to LUCE whenever there
  // are no DDP numbers to show.
  const showDdpArea = !!ddpAreaStats && areaView === "ddp";
  const setAreaView = (v: "luce" | "ddp") => onAreaViewChange?.(v);

  const [view, setView] = useState<"list" | "filters">("list");
  const [sortNewest, setSortNewest] = useState(true);

  // Sorted copy: never sort filteredGroups in place, it is MapSection state.
  // Each date is parsed once, before sorting. Parsing inside the comparator
  // parsed about 1.2 million dates for 50,000 reports (two per comparison).
  const sortedGroups = useMemo(() => {
    const dated = filteredGroups
      .filter((g) => g.length > 0)
      .map((g) => ({ g, time: parseMDY(g[0].Date).getTime() }));
    dated.sort((a, b) => {
      // A date that won't parse goes last in either order.
      const aBad = Number.isNaN(a.time);
      const bBad = Number.isNaN(b.time);
      if (aBad || bBad) return Number(aBad) - Number(bBad);
      return sortNewest ? b.time - a.time : a.time - b.time;
    });
    return dated.map(({ g }) => g);
  }, [filteredGroups, sortNewest]);

  // Show the list in pages, and go back to the first page whenever the list
  // itself changes (a filter, the sort order, new reports). Compared by content,
  // not by array: MapSection rebuilds filteredGroups when the town outlines
  // finish loading, even though the reports in it are the same.
  const listSignature = useMemo(
    () => sortedGroups.map((g) => g[0].id).join(","),
    [sortedGroups],
  );
  const [visibleCount, setVisibleCount] = useState(LIST_PAGE_SIZE);
  const [countedSignature, setCountedSignature] = useState(listSignature);
  if (countedSignature !== listSignature) {
    setCountedSignature(listSignature);
    setVisibleCount(LIST_PAGE_SIZE);
  }
  const visibleGroups = sortedGroups.slice(0, visibleCount);

  const sortedPOIs = useMemo(
    () => [...pois].sort((a, b) => a.Name.localeCompare(b.Name)),
    [pois],
  );
  const sortedCameras = useMemo(
    () =>
      [...flockCameras].sort((a, b) =>
        (a.Operator || "").localeCompare(b.Operator || ""),
      ),
    [flockCameras],
  );

  const reportCount = sortedGroups.length;

  // -------------------------------------------------- active filter chips
  const dateSummary =
    filterDateStart && filterDateEnd
      ? `${formatDate(filterDateStart)} – ${formatDate(filterDateEnd)}`
      : filterDateStart
        ? `Since ${formatDate(filterDateStart)}`
        : filterDateEnd
          ? `Until ${formatDate(filterDateEnd)}`
          : "";
  const areaSummary = filterTown
    ? titleCase(filterTown)
    : filterCounty
      ? `${titleCase(filterCounty)} County`
      : "";
  const locationLabel =
    LOCATION_OPTIONS.find((o) => o.value === filterLocation)?.label ?? filterLocation;

  const chips: { key: string; label: string; clear: () => void }[] = [];
  if (dateSummary)
    chips.push({
      key: "date",
      label: dateSummary,
      clear: () => {
        setFilterDateStart("");
        setFilterDateEnd("");
      },
    });
  if (areaSummary)
    chips.push({ key: "area", label: areaSummary, clear: () => onCountyChange("") });
  if (filterActivity)
    chips.push({
      key: "activity",
      label: capFirst(filterActivity),
      clear: () => setFilterActivity(""),
    });
  if (filterLocation)
    chips.push({ key: "location", label: locationLabel, clear: () => setFilterLocation("") });
  if (filterText)
    chips.push({
      key: "text",
      label: `“${filterText}”`,
      clear: () => setFilterText(""),
    });

  // ------------------------------------------------------------- content
  let content: React.ReactNode;
  const backToList = `Back to ${reportCount} report${reportCount === 1 ? "" : "s"}`;

  if (currentEvent && currentEvent.length > 0) {
    const pos = sortedGroups.findIndex((g) => g[0].id === currentEvent[0].id);
    // "Newer"/"Older" always mean by date, whichever way the list is sorted.
    const newerIdx = pos < 0 ? -1 : sortNewest ? pos - 1 : pos + 1;
    const olderIdx = pos < 0 ? -1 : sortNewest ? pos + 1 : pos - 1;
    const newer = sortedGroups[newerIdx];
    const older = sortedGroups[olderIdx];
    content = (
      <EventDetail
        key={currentEvent[0].id}
        group={currentEvent}
        backLabel={backToList}
        onBack={() => setCurrentEvent(null)}
        onNewer={newer ? () => setCurrentEvent(newer) : undefined}
        onOlder={older ? () => setCurrentEvent(older) : undefined}
        sheet={sheet}
      />
    );
  } else if (currentPOI) {
    content = (
      <SimpleDetail
        kind="poi"
        title={currentPOI.Name}
        subtitle="Place of Interest"
        rows={[{ label: "Address", value: currentPOI.Address }]}
        sheet={sheet}
        backLabel="Back to places of interest"
        onBack={() => {
          setCurrentPOI(null);
          setActiveListTab("pois");
        }}
      />
    );
  } else if (currentFlockCamera) {
    content = (
      <SimpleDetail
        kind="flock"
        title="Flock Camera"
        subtitle="License plate reader"
        rows={[
          { label: "Manufacturer", value: currentFlockCamera.Manufacturer },
          { label: "Operator", value: currentFlockCamera.Operator },
        ]}
        sheet={sheet}
        backLabel="Back to Flock cameras"
        onBack={() => {
          setCurrentFlockCamera(null);
          setActiveListTab("flock");
        }}
      />
    );
  } else if (view === "filters") {
    content = (
      <div className="flex min-h-full flex-col">
        <div
          className={`mb-1 grid grid-cols-[1fr_auto_1fr] items-center ${
            sheet ? "sticky top-0 z-10 -mx-5 border-b border-surface-muted bg-white px-5 py-3" : ""
          }`}
        >
          {sheet ? (
            <button
              type="button"
              onClick={() => setView("list")}
              aria-label="Close filters"
              className="flex cursor-pointer items-center justify-self-start border-none bg-transparent p-1 text-fg hover:bg-transparent"
            >
              <X size={20} />
            </button>
          ) : (
            <button type="button" onClick={() => setView("list")} className={`${backLink} justify-self-start`}>
              <ChevronLeft size={16} /> Back to reports
            </button>
          )}
          <h2 className="m-0 text-xl text-brand-primary">Filters</h2>
          <button
            type="button"
            onClick={onClearAll}
            className="cursor-pointer justify-self-end border-none bg-transparent p-0 text-sm font-semibold text-brand-primary underline hover:bg-transparent"
          >
            Clear all
          </button>
        </div>

        <FilterSection
          title="Date"
          summary={dateSummary || "All dates"}
          defaultOpen
        >
          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1 text-xs font-semibold text-fg">
              From
              <input
                type="date"
                value={filterDateStart}
                onChange={(e) => setFilterDateStart(e.target.value)}
                className={field}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-fg">
              To
              <input
                type="date"
                value={filterDateEnd}
                onChange={(e) => setFilterDateEnd(e.target.value)}
                className={field}
              />
            </label>
          </div>
        </FilterSection>

        <FilterSection
          title="County / Town"
          summary={
            filterTown
              ? `${titleCase(filterCounty)} County · ${titleCase(filterTown)}`
              : filterCounty
                ? `${titleCase(filterCounty)} County · All towns`
                : "All counties · All towns"
          }
          defaultOpen
        >
          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-fg">
              County
              <select
                value={filterCounty}
                onChange={(e) => onCountyChange(e.target.value)}
                className={field}
              >
                <option value="">All counties</option>
                {counties.map((c) => (
                  <option key={c} value={c}>
                    {titleCase(c)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-fg">
              Town
              <select
                value={filterTown}
                onChange={(e) => onTownChange(e.target.value)}
                className={field}
              >
                <option value="">
                  {filterCounty ? `All towns in ${titleCase(filterCounty)}` : "All towns"}
                </option>
                {townOptions.map((t) => (
                  <option key={t} value={t}>
                    {titleCase(t)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </FilterSection>

        {/* Phones only (desktop has it under Map layers). Placed straight after
            County / Town rather than at the bottom: it is one of the most
            looked-for views, and many people never scroll this far down. */}
        {sheet && (
          <label className="flex cursor-pointer items-center justify-between gap-3 border-b border-surface-muted py-3">
            <span className="flex flex-col">
              <span className="text-base font-bold text-brand-primary">Deportation Statistics</span>
              <span className="text-xs text-fg-muted">
                Official DDP numbers, separate from LUCE reports
              </span>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={showTownStats}
              onChange={(e) => {
                setShowTownStats(e.target.checked);
                // Turning DDP on is a request to see it, so the area header
                // switches to it rather than leaving it one tap away.
                if (e.target.checked) setAreaView("ddp");
              }}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className="relative h-6 w-11 shrink-0 rounded-full bg-surface-muted transition-colors peer-checked:bg-brand-primary peer-focus-visible:ring-2 peer-focus-visible:ring-brand-primary after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform after:content-[''] peer-checked:after:translate-x-5"
            />
          </label>
        )}

        {sheet && (
          <FilterSection
            title="Point Type"
            summary={
              [
                showReports && "Reports",
                showPOIs && "POIs",
                showFlockCameras && "Flock cameras",
              ]
                .filter(Boolean)
                .join(", ") || "Nothing shown"
            }
          >
            <div className="flex flex-col gap-2">
              {(
                [
                  ["events", "abduction", "Reports", showReports],
                  ["pois", "poi", "Places of interest", showPOIs],
                  ["flock", "flock", "Flock cameras", showFlockCameras],
                ] as const
              ).map(([key, kind, label, on]) => (
                <label
                  key={key}
                  className="flex cursor-pointer items-center gap-2.5 text-sm text-fg [&_input]:size-4 [&_input]:accent-brand-primary"
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={(e) => onToggleLayer(key, e.target.checked)}
                  />
                  <MarkerIcon kind={kind} size={12} />
                  {label}
                </label>
              ))}
            </div>
          </FilterSection>
        )}

        <FilterSection
          title="Incident Type"
          summary={filterActivity ? capFirst(filterActivity) : "All incident types"}
        >
          <select
            value={filterActivity}
            onChange={(e) => setFilterActivity(e.target.value)}
            className={field}
            aria-label="Incident type"
          >
            <option value="">All incident types</option>
            <option value="sighting">Sighting</option>
            <option value="abduction">Abduction</option>
          </select>
        </FilterSection>

        <FilterSection
          title="Location Type"
          summary={filterLocation ? locationLabel : "All locations"}
        >
          <select
            value={filterLocation}
            onChange={(e) => setFilterLocation(e.target.value)}
            className={field}
            aria-label="Location type"
          >
            <option value="">All locations</option>
            {LOCATION_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </FilterSection>

        <FilterSection title="Description" summary={filterText ? `“${filterText}”` : "Any"}>
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Search description"
            className={field}
            aria-label="Search description"
          />
        </FilterSection>

        <div
          className={`sticky bottom-0 mt-auto bg-white pt-4 ${
            sheet ? "-mx-5 border-t border-surface-muted px-5 pb-4" : ""
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setActiveListTab("events");
              setView("list");
            }}
            className="w-full cursor-pointer rounded-lg py-3 text-base font-bold"
          >
            Show {reportCount} report{reportCount === 1 ? "" : "s"}
          </button>
        </div>
      </div>
    );
  } else {
    const tabs: { key: ListTab; label: string; count: number; on: boolean }[] = [
      { key: "events", label: "Reports", count: reportCount, on: showReports },
      { key: "pois", label: "POIs", count: pois.length, on: showPOIs },
      { key: "flock", label: "Flock", count: flockCameras.length, on: showFlockCameras },
    ];
    const visibleTabs = tabs.filter((t) => t.on);
    const areaName = luceAreaStats
      ? luceAreaStats.type === "county"
        ? `${titleCase(luceAreaStats.name)} County`
        : titleCase(luceAreaStats.name)
      : "";

    content = (
      <div className="flex flex-col gap-3">
        {luceAreaStats && sheet ? (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                {/* With DDP on, the dataset label becomes a two-way switch so
                    both datasets live in the sheet, in the same layout, rather
                    than DDP floating over the map as a separate card. */}
                {ddpAreaStats ? (
                  <DatasetSwitch showDdp={showDdpArea} onChange={setAreaView} />
                ) : (
                  <div className="text-xs text-fg-muted">LUCE reports</div>
                )}
                <h2 className="m-0 text-[1.75rem] leading-tight text-brand-primary">
                  {areaName}
                </h2>
              </div>
              <CloseButton onClick={() => onCountyChange("")} label="Clear area" />
            </div>
            {showDdpArea && ddpAreaStats ? (
              <DdpAreaTiles
                stats={ddpAreaStats}
                showPerCapita={showPerCapita}
                onTogglePerCapita={onTogglePerCapita}
              />
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {[
                  ["Abductions", luceAreaStats.byActivity[INCIDENT_TYPES.ABDUCTION]],
                  ["People taken", luceAreaStats.abducted],
                  ["Sightings", luceAreaStats.byActivity[INCIDENT_TYPES.SIGHTING]],
                ].map(([label, n]) => (
                  <div
                    key={label}
                    className="flex flex-col items-center rounded-lg bg-brand-primary px-1 py-2.5 text-white"
                  >
                    <span className="text-2xl leading-tight font-bold">{n}</span>
                    <span className="text-[0.7rem]">{label}</span>
                  </div>
                ))}
              </div>
            )}
            {luceAreaStats.type === "town" && filterCounty && (
              <button
                type="button"
                onClick={() => onCountyChange(filterCounty)}
                className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border-none bg-brand-primary-light py-2.5 text-sm font-bold text-brand-primary hover:bg-surface-muted"
              >
                <ArrowLeft size={15} /> Back to {titleCase(filterCounty)} County
              </button>
            )}
            {showDdpArea ? (
              <DdpSourcesToggle
                showCaveat={showPerCapita && typeof ddpAreaStats?.population === "number"}
              >
                {ddpSourceNote}
              </DdpSourcesToggle>
            ) : (
              <p className="m-0 text-xs leading-snug text-fg-muted">
                Community-submitted reports verified by LUCE. Counts reflect the
                current date range and selected area.
              </p>
            )}
          </div>
        ) : luceAreaStats ? (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              className={`${backLink} self-start`}
              onClick={() =>
                luceAreaStats.type === "town" && filterCounty
                  ? onCountyChange(filterCounty)
                  : onCountyChange("")
              }
            >
              <ChevronLeft size={16} />
              {luceAreaStats.type === "town" && filterCounty
                ? `Back to ${titleCase(filterCounty)} County`
                : "Back to all of Massachusetts"}
            </button>
            <div>
              {ddpAreaStats ? (
                <DatasetSwitch showDdp={showDdpArea} onChange={setAreaView} />
              ) : (
                <div className="text-xs text-fg-muted">LUCE reports in</div>
              )}
              <h2 className="m-0 text-[1.75rem] leading-tight text-brand-primary">
                {areaName}
              </h2>
            </div>
            {showDdpArea && ddpAreaStats ? (
              <DdpAreaTiles
                stats={ddpAreaStats}
                showPerCapita={showPerCapita}
                onTogglePerCapita={onTogglePerCapita}
              />
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {[
                  ["Abductions", luceAreaStats.byActivity[INCIDENT_TYPES.ABDUCTION]],
                  ["People taken", luceAreaStats.abducted],
                  ["Sightings", luceAreaStats.byActivity[INCIDENT_TYPES.SIGHTING]],
                ].map(([label, n]) => (
                  <div
                    key={label}
                    className="flex flex-col items-center rounded-lg bg-brand-primary px-1 py-2.5 text-white"
                  >
                    <span className="text-2xl leading-tight font-bold">{n}</span>
                    <span className="text-[0.7rem]">{label}</span>
                  </div>
                ))}
              </div>
            )}
            {!showDdpArea &&
              (luceAreaStats.poiCount > 0 || luceAreaStats.flockCameraCount > 0) && (
              <div className="text-xs text-fg">
                {luceAreaStats.poiCount > 0 && (
                  <>
                    <b>{luceAreaStats.poiCount}</b> place
                    {luceAreaStats.poiCount === 1 ? "" : "s"} of interest
                  </>
                )}
                {luceAreaStats.poiCount > 0 && luceAreaStats.flockCameraCount > 0 && " · "}
                {luceAreaStats.flockCameraCount > 0 && (
                  <>
                    <b>{luceAreaStats.flockCameraCount}</b> Flock camera
                    {luceAreaStats.flockCameraCount === 1 ? "" : "s"}
                  </>
                )}
              </div>
            )}
            {showDdpArea ? (
              <DdpSourcesToggle
                showCaveat={showPerCapita && typeof ddpAreaStats?.population === "number"}
              >
                {ddpSourceNote}
              </DdpSourcesToggle>
            ) : (
              <p className="m-0 text-xs leading-snug text-fg-muted">
                Community-submitted reports verified by LUCE. Counts reflect the
                current date range and selected area.
              </p>
            )}
          </div>
        ) : null}

        {/* While the area header shows DDP stats, the LUCE report list (tabs,
            count, chips, cards) is hidden: it is LUCE data and would read as
            belonging to the DDP numbers above it. The Filters button stays so
            the area and dates can still be changed. */}
        {!showDdpArea && visibleTabs.length > 1 && (
          <div className="flex gap-1 rounded-lg bg-brand-primary-light p-1" role="tablist">
            {visibleTabs.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={activeListTab === t.key}
                onClick={() => setActiveListTab(t.key)}
                className={`flex-1 cursor-pointer rounded-md px-1.5 py-1.5 text-[0.8rem] font-semibold whitespace-nowrap ${
                  activeListTab === t.key
                    ? "bg-brand-primary text-white hover:bg-brand-primary-hover"
                    : "bg-transparent text-brand-primary hover:bg-brand-primary/10"
                }`}
              >
                {t.label} ({t.count})
              </button>
            ))}
          </div>
        )}

        {(
          <>
            <div className="flex items-center gap-2">
              {showDdpArea ? (
                <span className="flex-1" />
              ) : sheet ? (
                <span className="flex-1 text-base font-bold text-fg">
                  {activeListTab === "events"
                    ? `${reportCount} report${reportCount === 1 ? "" : "s"}`
                    : activeListTab === "pois"
                      ? `${pois.length} places of interest`
                      : `${flockCameras.length} Flock cameras`}
                </span>
              ) : (
              <label className="relative min-w-0 flex-1">
                <Search
                  size={15}
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-muted"
                />
                <input
                  type="text"
                  value={filterCity}
                  onChange={(e) => setFilterCity(e.target.value)}
                  placeholder="Search town"
                  aria-label="Search town"
                  className={`${field} rounded-full pl-8`}
                />
              </label>
              )}
              <button
                type="button"
                onClick={() => setView("filters")}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border-[1.5px] border-brand-primary bg-white px-3.5 py-1.5 text-sm font-semibold text-brand-primary hover:bg-brand-primary-light"
              >
                <SlidersHorizontal size={14} /> Filters
                {chips.length > 0 && (
                  <span className="flex size-5 items-center justify-center rounded-full bg-brand-primary text-[0.7rem] text-white">
                    {chips.length}
                  </span>
                )}
              </button>
            </div>

            {!showDdpArea && chips.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {chips.map((c) => (
                  <span
                    key={c.key}
                    className="inline-flex items-center gap-1 rounded-full bg-accent-highlight px-2.5 py-1 text-xs font-semibold text-fg"
                  >
                    {c.label}
                    <button
                      type="button"
                      onClick={c.clear}
                      aria-label={`Clear ${c.label}`}
                      className="flex cursor-pointer items-center border-none bg-transparent p-0 text-fg hover:bg-transparent hover:text-brand-primary"
                    >
                      <X size={12} strokeWidth={3} />
                    </button>
                  </span>
                ))}
                <button
                  type="button"
                  onClick={onClearAll}
                  className="cursor-pointer border-none bg-transparent px-1 py-0 text-xs font-semibold text-link underline hover:bg-transparent"
                >
                  clear all
                </button>
              </div>
            )}
          </>
        )}

        {!showDdpArea && activeListTab === "events" && showReports && (
          <>
            <div className={`flex items-center justify-between ${sheet ? "hidden" : ""}`}>
              <span className="text-sm font-bold text-fg">
                {reportCount} report{reportCount === 1 ? "" : "s"}
                {luceAreaStats ? ` in ${areaName}` : ""}
              </span>
              <label className="flex items-center gap-1 text-xs text-fg-muted">
                Sort:
                <select
                  value={sortNewest ? "newest" : "oldest"}
                  onChange={(e) => setSortNewest(e.target.value === "newest")}
                  className="cursor-pointer border-none bg-transparent p-0 text-xs font-semibold text-brand-primary"
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                </select>
              </label>
            </div>
            {loading ? (
              <div className="py-6 text-center text-sm text-fg-muted">Loading reports…</div>
            ) : reportCount === 0 ? (
              <div className="py-6 text-center text-sm text-fg-muted">
                No reports found.
                {dateSummary && (
                  <>
                    {" "}
                    Try{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setFilterDateStart("");
                        setFilterDateEnd("");
                      }}
                      className="cursor-pointer border-none bg-transparent p-0 font-semibold text-link underline hover:bg-transparent"
                    >
                      clearing the date filter
                    </button>
                    .
                  </>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {visibleGroups.map((g) => (
                  <ReportCard key={g[0].id} group={g} onClick={() => setCurrentEvent(g)} />
                ))}
                {visibleGroups.length < sortedGroups.length && (
                  <>
                    {/* Same look as the Data page's "Load more" on phones. */}
                    <button
                      type="button"
                      onClick={() => setVisibleCount((n) => n + LIST_PAGE_SIZE)}
                      className="mt-2 w-full cursor-pointer rounded-lg bg-brand-primary-light py-3 text-sm font-bold text-brand-primary hover:bg-surface-muted"
                    >
                      Load more reports
                    </button>
                    <p className="text-center text-xs text-fg-muted">
                      Showing {visibleGroups.length} of {sortedGroups.length}
                    </p>
                  </>
                )}
              </div>
            )}
          </>
        )}

        {!showDdpArea && activeListTab === "pois" && showPOIs && (
          <>
            <span className="text-sm font-bold text-fg">
              {pois.length} place{pois.length === 1 ? "" : "s"} of interest
            </span>
            {loadingPOIs ? (
              <div className="py-6 text-center text-sm text-fg-muted">Loading…</div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {sortedPOIs.length === 0 && (
                  <div className="py-6 text-center text-sm text-fg-muted">
                    No places of interest found.
                  </div>
                )}
                {sortedPOIs.map((poi) => (
                  <button
                    key={poi.id}
                    type="button"
                    className={card}
                    onClick={() => {
                      setCurrentPOI(poi);
                      setCurrentEvent(null);
                      setCurrentFlockCamera(null);
                    }}
                  >
                    <MarkerIcon kind="poi" size={14} />
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-bold text-brand-primary">{poi.Name}</span>
                      <span className="text-sm text-fg-muted">{poi.Address}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {!showDdpArea && activeListTab === "flock" && showFlockCameras && (
          <>
            <span className="text-sm font-bold text-fg">
              {flockCameras.length} Flock camera{flockCameras.length === 1 ? "" : "s"}
            </span>
            {loadingFlockCameras ? (
              <div className="py-6 text-center text-sm text-fg-muted">Loading…</div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {sortedCameras.length === 0 && (
                  <div className="py-6 text-center text-sm text-fg-muted">
                    No Flock cameras found.
                  </div>
                )}
                {sortedCameras.map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    className={card}
                    onClick={() => {
                      setCurrentFlockCamera(cam);
                      setCurrentEvent(null);
                      setCurrentPOI(null);
                    }}
                  >
                    <MarkerIcon kind="flock" size={14} />
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-bold text-brand-primary">
                        {cam.Operator || "Flock Camera"}
                      </span>
                      <span className="text-sm text-fg-muted">
                        {cam.Manufacturer || "Manufacturer unknown"}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {visibleTabs.length === 0 && (
          <div className="py-6 text-center text-sm text-fg-muted">
            Every layer is hidden. Turn one back on from{" "}
            {sheet ? "Filters → Point Type" : "Map layers"}.
          </div>
        )}
      </div>
    );
  }

  if (sheet) {
    // Filters take the whole screen on a phone, over the header and the
    // hotline bar. Portaled to <body>: MapSection's fixed root is its own
    // stacking context, so no z-index from in here could clear the header.
    if (view === "filters" && !currentEvent && !currentPOI && !currentFlockCamera) {
      return createPortal(
        // No vertical padding on the scroller itself: sticky children stop at
        // its padding edge, so py-4 here left a 16px strip above the header and
        // below the "Show N reports" bar where scrolling filters showed through.
        <div className="fixed inset-0 z-[100001] overflow-y-auto bg-white px-5">
          {content}
        </div>,
        document.body,
      );
    }
    return (
      <aside
        data-map-sheet={open ? "open" : "collapsed"}
        className={`fixed inset-x-0 bottom-(--hotline-h) z-[2000] flex flex-col rounded-t-2xl bg-white shadow-[0_-4px_16px_rgba(0,0,0,0.15)] transition-[height] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] ${
          open ? "h-[52dvh]" : "h-11"
        }`}
      >
        <button
          type="button"
          onClick={onToggleOpen}
          aria-label={open ? "Collapse panel" : "Expand panel"}
          aria-expanded={open}
          className="flex h-8 w-full shrink-0 cursor-pointer items-center justify-center rounded-t-2xl border-none bg-transparent p-0 hover:bg-transparent"
        >
          <span className="h-1 w-10 rounded-full bg-line/60" />
        </button>
        {open && (
          <div className="box-border min-h-0 flex-1 overflow-y-auto px-5 pb-4">{content}</div>
        )}
      </aside>
    );
  }

  return (
    <aside
      data-map-sidebar={open ? "open" : "closed"}
      className={`fixed top-(--nav-h) bottom-0 z-[2000] w-(--sidebar-w) bg-white shadow-[2px_0_8px_rgba(0,0,0,0.12)] transition-[left] duration-300 ease-in-out ${
        open ? "left-0" : "left-[calc(-1*var(--sidebar-w))]"
      }`}
    >
      <div className="box-border h-full overflow-y-auto px-5 py-4 [scrollbar-width:thin]">
        {content}
      </div>
      <button
        type="button"
        onClick={onToggleOpen}
        aria-label={open ? "Collapse sidebar" : "Expand sidebar"}
        title={open ? "Collapse sidebar" : "Expand sidebar"}
        className="absolute top-1/2 -right-6 flex h-16 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-r-md border-none bg-white p-0 text-brand-primary shadow-[2px_0_6px_rgba(0,0,0,0.15)] hover:bg-surface-subtle"
      >
        {open ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
      </button>
    </aside>
  );
};

export default MapSidebar;
