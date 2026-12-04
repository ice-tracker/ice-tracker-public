"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import Taskbar from "@/components/taskbar/Taskbar";
import TabSwitcher from "@/components/data/TabSwitcher";
import DataTable from "@/components/data/DataTable";
import DataFilters from "@/components/data/DataFilters";
import ExportButton from "@/components/data/ExportButton";
import DuplicatesPopover from "@/components/data/DuplicatesPopover";
import ReportVisibilityToggle from "@/components/data/ReportVisibilityToggle";
import DuplicatesReviewPanel from "@/components/data/DuplicatesReviewPanel";
import { Shield, EyeOff, Info } from "lucide-react";
import { MarkerIcon } from "@/components/map/Legend";
import VerifiedBadge from "@/components/map/left-bar/VerifiedBadge";
import type { MobileSortOption } from "@/components/data/DataTable";
import { activityToIncidentType, INCIDENT_TYPES } from "@/constants/incident";
import {
  PointData,
  PlaceOfInterest,
  FlockCamera,
  TownStatsEntry,
  TownStatsMap,
  TownStatsResponse,
  TabType,
  LogEntry,
  DuplicatesResponse,
} from "@/types/data";
import dynamic from "next/dynamic";

// "View on map ->" is a link, per the Figma table, rather than a filled button.
const viewMapLink =
  "font-semibold whitespace-nowrap text-link underline underline-offset-2 hover:text-brand-primary";

const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

// A report hidden from the public site. Admin-only: these rows are never sent
// to signed-out visitors, so this styling only ever shows to an admin.
//
// The muting is done with an explicit text colour rather than `opacity`. An
// opacity below 1 creates a stacking context on the <tr>, which trapped the
// visibility modal rendered inside the row: its z-index stopped competing
// globally, so the blue sticky table head and taskbar painted over it, and the
// modal inherited the row's transparency on top of that. Only the unhide flow
// hit this, because only hidden rows carry this class. The ! beats the table's
// zebra striping and row hover.
const hiddenRow =
  "bg-[#fffbeb]! hover:bg-[#fef3c7]! [&_td]:text-[#9ca3af] hover:[&_td]:text-fg-muted";

function parseMDY(dateStr: string) {
  const [month, day, year] = dateStr.split("/");
  return new Date(`${year}-${month}-${day}`);
}

const InfoButton = dynamic(() => import("@/components/data/InfoButton"), {
  ssr: false,
  loading: () => null,
});

export default function DataPage() {
  const { isSignedIn, isLoaded } = useUser();
  const [activeTab, setActiveTab] = useState<TabType>("reports");

  // Data states
  const [reports, setReports] = useState<PointData[]>([]);
  const [pois, setPois] = useState<PlaceOfInterest[]>([]);
  const [flockCameras, setFlockCameras] = useState<FlockCamera[]>([]);
  const [townStatsMap, setTownStatsMap] = useState<TownStatsMap>({});
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [duplicatesData, setDuplicatesData] = useState<DuplicatesResponse>({
    exactGroups: [],
    relatedGroups: [],
  });

  // Loading states
  const [loadingReports, setLoadingReports] = useState(true);
  const [loadingPois, setLoadingPois] = useState(true);
  const [loadingFlock, setLoadingFlock] = useState(true);
  const [loadingTownStats, setLoadingTownStats] = useState(true);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [loadingDuplicates, setLoadingDuplicates] = useState(true);

  // Reports filter states
  const [filterText, setFilterText] = useState("");
  const [filterDateStart, setFilterDateStart] = useState("");
  const [filterDateEnd, setFilterDateEnd] = useState("");
  const [filterActivity, setFilterActivity] = useState("");
  const [filterLocation, setFilterLocation] = useState("");
  const [filterCity, setFilterCity] = useState("");

  // Simple filter states
  const [poiSearchText, setPoiSearchText] = useState("");
  const [flockSearchText, setFlockSearchText] = useState("");
  const [townSearchText, setTownSearchText] = useState("");

  // Reports are fetched separately from the rest because the request depends on
  // auth: signed-in admins ask for hidden reports too (?includeHidden=true) so
  // they can review and restore them. Waiting for isLoaded avoids firing the
  // public request first and then immediately refetching.
  useEffect(() => {
    if (!isLoaded) return;
    setLoadingReports(true);
    fetch(isSignedIn ? "/api/points?includeHidden=true" : "/api/points")
      .then((res) => res.json())
      .then((data: PointData[]) => {
        setReports(data);
        setLoadingReports(false);
      })
      .catch((error) => {
        console.error("Error fetching reports:", error);
        setLoadingReports(false);
      });
  }, [isLoaded, isSignedIn]);

  // Fetch public data on mount
  useEffect(() => {
    fetch("/api/poi")
      .then((res) => res.json())
      .then((data: PlaceOfInterest[]) => {
        setPois(data);
        setLoadingPois(false);
      })
      .catch((error) => {
        console.error("Error fetching POIs:", error);
        setLoadingPois(false);
      });

    fetch("/api/flock")
      .then((res) => res.json())
      .then((data: FlockCamera[]) => {
        setFlockCameras(data);
        setLoadingFlock(false);
      })
      .catch((error) => {
        console.error("Error fetching Flock cameras:", error);
        setLoadingFlock(false);
      });

    fetch("/api/town-stats")
      .then((res) => res.json())
      .then((data: TownStatsResponse) => {
        const aggregated: TownStatsMap = {};
        for (const r of data.arrests || []) {
          if (!aggregated[r.town]) aggregated[r.town] = { arrests: 0, detainers: 0 };
          aggregated[r.town].arrests += r.count;
        }
        for (const r of data.detainers || []) {
          if (!aggregated[r.town]) aggregated[r.town] = { arrests: 0, detainers: 0 };
          aggregated[r.town].detainers += r.count;
        }
        setTownStatsMap(aggregated);
        setLoadingTownStats(false);
      })
      .catch((error) => {
        console.error("Error fetching town stats:", error);
        setLoadingTownStats(false);
      });
  }, []);

  // Fetch audit logs when signed in
  useEffect(() => {
    if (!isSignedIn) return;
    fetch("/api/logs")
      .then((res) => res.json())
      .then((data: LogEntry[]) => {
        setLogs(data);
        setLoadingLogs(false);
      })
      .catch((error) => {
        console.error("Error fetching logs:", error);
        setLoadingLogs(false);
      });
  }, [isSignedIn]);

  // Fetch duplicate-report groups when signed in (admin-only endpoint)
  useEffect(() => {
    if (!isSignedIn) return;
    fetch("/api/reports/duplicates")
      .then((res) => res.json())
      .then((data: DuplicatesResponse) => {
        setDuplicatesData(data);
        setLoadingDuplicates(false);
      })
      .catch((error) => {
        console.error("Error fetching duplicate reports:", error);
        setLoadingDuplicates(false);
      });
  }, [isSignedIn]);

  // Clear filters
  const handleClearFilters = () => {
    if (activeTab === "reports") {
      setFilterText("");
      setFilterDateStart("");
      setFilterDateEnd("");
      setFilterActivity("");
      setFilterLocation("");
      setFilterCity("");
    } else if (activeTab === "poi") {
      setPoiSearchText("");
    } else if (activeTab === "flock") {
      setFlockSearchText("");
    } else if (activeTab === "townStats") {
      setTownSearchText("");
    }
  };

  // Reflect a visibility change in local state. The row stays in the admin's
  // table either way — only its Hidden flag moves.
  const setReportHidden = useCallback((id: number, hidden: boolean) => {
    setReports((rs) => rs.map((r) => (r.id === id ? { ...r, Hidden: hidden } : r)));
  }, []);

  // Same, for the Duplicates review tab. A hidden report is a resolved
  // duplicate, so it also drops out of its group (and the group disappears once
  // only one report is left in it), matching what /api/reports/duplicates would
  // return on a refetch.
  const hideDuplicateReport = useCallback(
    (id: number, hidden: boolean) => {
      if (hidden) {
        setDuplicatesData((prev) => ({
          exactGroups: prev.exactGroups
            .map((g) => ({ ...g, reports: g.reports.filter((r) => r.id !== id) }))
            .filter((g) => g.reports.length > 1),
          relatedGroups: prev.relatedGroups
            .map((g) => ({ ...g, reports: g.reports.filter((r) => r.id !== id) }))
            .filter((g) => g.reports.length > 1),
        }));
      }
      setReportHidden(id, hidden);
    },
    [setReportHidden]
  );

  // Filtered reports
  const filteredReports = useMemo(() => {
    return reports.filter((event) => {
      // The one search box covers description and city.
      const q = filterText.trim().toLowerCase();
      const matchText =
        q === "" ||
        (event.Description || "").toLowerCase().includes(q) ||
        (event.City || "").toLowerCase().includes(q);

      // "Presence" and "Sighting" are the same activity, just renamed — old
      // rows still say "Presence" in the DB, new ones say "Sighting". Treat
      // them as one bucket regardless of which the row/filter says.
      const eventActivityLower = event.Activity.toLowerCase();
      const filterActivityLower = filterActivity.toLowerCase();
      const matchActivity =
        filterActivity === "" ||
        eventActivityLower === filterActivityLower ||
        (filterActivityLower === "presence" &&
          eventActivityLower === "sighting");

      const matchLocation =
        filterLocation === "" ||
        event.Location.toLowerCase() === filterLocation.toLowerCase();

      const matchCity =
        filterCity.trim() === "" ||
        (event.City || "").toLowerCase().includes(filterCity.toLowerCase());

      let matchDate = true;
      if (filterDateStart || filterDateEnd) {
        const eventDateObj = parseMDY(event.Date);
        const startDateObj = filterDateStart ? new Date(filterDateStart) : null;
        const endDateObj = filterDateEnd ? new Date(filterDateEnd) : null;
        matchDate =
          (!startDateObj || eventDateObj >= startDateObj) &&
          (!endDateObj || eventDateObj <= endDateObj);
      }

      return matchText && matchActivity && matchLocation && matchCity && matchDate;
    });
  }, [reports, filterText, filterActivity, filterLocation, filterCity, filterDateStart, filterDateEnd]);

  // Filtered POIs
  const filteredPois = useMemo(() => {
    if (poiSearchText.trim() === "") return pois;
    const search = poiSearchText.toLowerCase();
    return pois.filter(
      (poi) =>
        poi.Name.toLowerCase().includes(search) ||
        poi.Address.toLowerCase().includes(search)
    );
  }, [pois, poiSearchText]);

  // Filtered Flock cameras
  const filteredFlock = useMemo(() => {
    if (flockSearchText.trim() === "") return flockCameras;
    const search = flockSearchText.toLowerCase();
    return flockCameras.filter(
      (cam) =>
        cam.Manufacturer.toLowerCase().includes(search) ||
        cam.Operator.toLowerCase().includes(search)
    );
  }, [flockCameras, flockSearchText]);

  // Town stats as array
  const townStatsArray: TownStatsEntry[] = useMemo(() => {
    return Object.entries(townStatsMap).map(([town, data]) => ({
      town,
      arrests: data.arrests,
      detainers: data.detainers,
    }));
  }, [townStatsMap]);

  // Filtered town stats
  const filteredTownStats = useMemo(() => {
    if (townSearchText.trim() === "") return townStatsArray;
    const search = townSearchText.toLowerCase();
    return townStatsArray.filter((entry) =>
      entry.town.toLowerCase().includes(search)
    );
  }, [townStatsArray, townSearchText]);

  // Column configurations
  const reportColumns = [
    {
      key: "Date",
      header: "Date",
      sortable: true,
      render: (value: string, row: PointData) => (
        <span className="whitespace-nowrap">
          {value}
          {row.Time ? <span className="text-fg-muted"> · {row.Time}</span> : null}
        </span>
      ),
    },
    { key: "Time", header: "Time", exportOnly: true },
    {
      key: "City",
      header: "City",
      sortable: true,
      render: (value: string) => (value ? titleCase(value) : "-"),
    },
    {
      key: "Activity",
      header: "Incident type",
      sortable: true,
      render: (value: string) => {
        const type = activityToIncidentType(value);
        return (
          <span className="inline-flex items-center gap-2 font-bold">
            <MarkerIcon
              kind={type === INCIDENT_TYPES.ABDUCTION ? "abduction" : "sighting"}
              size={12}
            />
            {type}
          </span>
        );
      },
    },
    { key: "NumAbducted", header: "Taken", sortable: true },
    {
      key: "Location",
      header: "Location type",
      sortable: true,
      render: (value: string, row: PointData) => (
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          {row.Sec && (
            <span
              className="inline-flex cursor-help items-center transition-transform duration-200 hover:scale-115"
              title="Secure location - coordinates anonymized for privacy"
            >
              <Shield size={14} strokeWidth={2.5} style={{ color: "var(--brand-primary)" }} />
            </span>
          )}
          {value}
        </div>
      ),
    },
    { key: "Description", header: "Description" },
    { key: "LogID", header: "Log ID", exportOnly: true },
    { key: "Latitude", header: "Latitude", exportOnly: true },
    { key: "Longitude", header: "Longitude", exportOnly: true },
    { key: "RandomLatitude", header: "RandomLatitude", exportOnly: true },
    { key: "RandomLongitude", header: "RandomLongitude", exportOnly: true },
    { key: "Sec", header: "Secure", exportOnly: true },
    { key: "Radius", header: "Radius (miles)", exportOnly: true },
    {
      key: "id",
      header: "",
      render: (value: number) => (
        <Link href={`/?point=${value}`} className={viewMapLink}>
          View on map &rarr;
        </Link>
      ),
    },
    {
      key: "RelReportID",
      header: "Related",
      render: (_value: any, row: PointData) => (
        <DuplicatesPopover currentRow={row} allReports={reports} />
      ),
    },
    ...(isSignedIn
      ? [
          {
            key: "_visibility",
            header: "Visibility",
            noExport: true,
            render: (_value: unknown, row: PointData) => (
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <ReportVisibilityToggle report={row} onChanged={setReportHidden} />
                {row.Hidden && (
                  <span className="inline-flex items-center gap-0.75 rounded-[10px] border border-[#fcd34d] bg-[#fef3c7] px-1.5 py-px text-[0.72em] font-semibold whitespace-nowrap text-[#b45309]">
                    <EyeOff size={11} strokeWidth={2.5} />
                    Hidden
                  </span>
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  // Phone layout of a report row (Figma "Updated mobile"): the table's columns
  // as a card. Admin-only controls (Related, Visibility) stay in the table.
  const reportCard = (row: PointData) => {
    const type = activityToIncidentType(row.Activity);
    return (
      <div
        className={`flex flex-col gap-2 rounded-xl border border-surface-muted bg-white p-4 font-body shadow-[0_1px_2px_rgba(0,0,0,0.04)] ${
          row.Hidden ? "opacity-60" : ""
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 font-sans text-lg font-bold text-brand-primary">
            <MarkerIcon
              kind={type === INCIDENT_TYPES.ABDUCTION ? "abduction" : "sighting"}
              size={12}
            />
            {type}
          </span>
          <span className="text-xs whitespace-nowrap text-fg-muted">
            {row.Date}
            {row.Time ? ` · ${row.Time}` : ""}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {row.Verified && <VerifiedBadge />}
          {row.Hidden && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#fcd34d] bg-[#fef3c7] px-2 py-0.5 text-[0.7rem] font-semibold text-[#b45309]">
              <EyeOff size={11} strokeWidth={2.5} /> Hidden
            </span>
          )}
        </div>
        <dl className="m-0 grid grid-cols-[1fr_1.3fr_auto] gap-x-4 text-sm">
          <dt className="text-xs text-fg-muted">City</dt>
          <dt className="text-xs text-fg-muted">Location</dt>
          <dt className="text-xs text-fg-muted">Taken</dt>
          <dd className="m-0 font-semibold text-fg">{row.City ? titleCase(row.City) : "-"}</dd>
          <dd className="m-0 flex items-center gap-1 font-semibold text-fg">
            {row.Sec && <Shield size={13} strokeWidth={2.5} className="text-brand-primary" />}
            {row.Location || "-"}
          </dd>
          <dd className="m-0 font-semibold text-fg">{row.NumAbducted ?? 0}</dd>
        </dl>
        {row.Description && (
          <p className="m-0 line-clamp-2 text-sm text-fg-muted">{row.Description}</p>
        )}
        <div className="flex items-center justify-between gap-2">
          <Link href={`/?point=${row.id}`} className={viewMapLink}>
            View on map &rarr;
          </Link>
          {isSignedIn && <ReportVisibilityToggle report={row} onChanged={setReportHidden} />}
        </div>
      </div>
    );
  };

  const reportSortOptions: MobileSortOption[] = [
    { label: "Newest first", key: "Date", dir: "desc" },
    { label: "Oldest first", key: "Date", dir: "asc" },
    { label: "Most taken", key: "NumAbducted", dir: "desc" },
    { label: "City (A–Z)", key: "City", dir: "asc" },
  ];
  const townSortOptions: MobileSortOption[] = [
    { label: "Most detainers", key: "detainers", dir: "desc" },
    { label: "Most arrests", key: "arrests", dir: "desc" },
    { label: "Town (A–Z)", key: "town", dir: "asc" },
  ];

  const poiColumns = [
    { key: "Name", header: "Name", sortable: true },
    { key: "Address", header: "Address", sortable: true },
    { key: "Latitude", header: "Latitude" },
    { key: "Longitude", header: "Longitude" },
    {
      key: "id",
      header: "",
      render: (value: number) => (
        <Link href={`/?poi=${value}`} className={viewMapLink}>
          View on map &rarr;
        </Link>
      ),
    },
  ];

  const flockColumns = [
    { key: "Manufacturer", header: "Manufacturer", sortable: true },
    { key: "Operator", header: "Operator", sortable: true },
    { key: "Latitude", header: "Latitude" },
    { key: "Longitude", header: "Longitude" },
    {
      key: "id",
      header: "",
      render: (value: number) => (
        <Link href={`/?camera=${value}`} className={viewMapLink}>
          View on map &rarr;
        </Link>
      ),
    },
  ];

  // Longest bar = the most detainers among the rows shown.
  const maxDetainers = Math.max(1, ...filteredTownStats.map((t) => t.detainers));
  const townStatsColumns = [
    { key: "town", header: "Town", sortable: true },
    { key: "arrests", header: "Arrests", sortable: true },
    { key: "detainers", header: "Detainers", sortable: true },
    {
      key: "_detainersBar",
      header: "Detainers (relative)",
      noExport: true,
      mobileHidden: true,
      render: (_v: unknown, row: TownStatsEntry) => (
        <div className="w-[min(28rem,40vw)]" aria-hidden="true">
          <div
            className="h-2.5 rounded-full bg-brand-primary"
            style={{ width: `${(row.detainers / maxDetainers) * 100}%` }}
          />
        </div>
      ),
    },
  ];

  const logsColumns = [
    {
      key: "createdAt",
      header: "Timestamp",
      sortable: true,
      render: (value: string) => new Date(value).toLocaleString(),
    },
    { key: "action", header: "Action", sortable: true },
    { key: "resource", header: "Table", sortable: true },
    { key: "resourceId", header: "Report ID", sortable: true },
    { key: "actorEmail", header: "Actor" },
    { key: "source", header: "Source" },
    { key: "reason", header: "Reason" },
    { key: "batchId", header: "Batch ID" },
  ];

  // Hidden reports are visible to an admin in the table but must not leave the
  // app in an export — the CSV is the one place an admin could accidentally
  // hand a hidden report to someone else.
  const exportableReports = useMemo(
    () => filteredReports.filter((r) => !r.Hidden),
    [filteredReports]
  );

  // Get current data and columns based on active tab. `exportData` defaults to
  // `data`; only reports differ.
  const getCurrentData = () => {
    switch (activeTab) {
      case "reports":
        return { data: filteredReports, exportData: exportableReports, columns: reportColumns, loading: loadingReports, filename: "reports" };
      case "poi":
        return { data: filteredPois, exportData: filteredPois, columns: poiColumns, loading: loadingPois, filename: "places-of-interest" };
      case "flock":
        return { data: filteredFlock, exportData: filteredFlock, columns: flockColumns, loading: loadingFlock, filename: "flock-cameras" };
      case "townStats":
        return { data: filteredTownStats, exportData: filteredTownStats, columns: townStatsColumns, loading: loadingTownStats, filename: "town-statistics" };
      case "logs":
        return { data: logs, exportData: logs, columns: logsColumns, loading: loadingLogs, filename: "audit-logs" };
    }
  };

  const currentData = getCurrentData();
  // A new search starts on page 1 (see resetPageKey in DataTable).
  const tablePageKey = JSON.stringify([
    filterText,
    filterDateStart,
    filterDateEnd,
    filterActivity,
    filterLocation,
    filterCity,
    poiSearchText,
    flockSearchText,
    townSearchText,
  ]);

  return (
    <>
      <Taskbar />
      <div className="mx-auto w-[92%] max-w-350 py-8 max-md:w-full max-md:px-2.5 max-md:py-4">
        <div className="mb-6 flex items-start justify-between gap-4 max-md:mb-4 max-md:items-center">
          <div>
            <h1 className="m-0 text-[2.5rem] font-bold text-brand-primary max-md:text-[1.8rem]">Data</h1>
            <p className="m-0 font-body text-fg-muted max-md:hidden">
              Every record behind the map, ready to search, sort and download.
            </p>
          </div>
          <InfoButton pdfUrl="/DataHandbook.pdf" label="Data Handbook" />
        </div>
        <TabSwitcher
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          showLogs={!!isSignedIn}
          showDuplicates={!!isSignedIn}
          counts={{
            reports: loadingReports ? undefined : reports.length,
            poi: loadingPois ? undefined : pois.length,
            flock: loadingFlock ? undefined : flockCameras.length,
            townStats: loadingTownStats ? undefined : `${townStatsArray.length} towns`,
          }}
        />

        <div className="flex flex-col">
          {activeTab === "duplicates" ? (
            <DuplicatesReviewPanel
              exactGroups={duplicatesData.exactGroups}
              relatedGroups={duplicatesData.relatedGroups}
              loading={loadingDuplicates}
              onVisibilityChanged={hideDuplicateReport}
            />
          ) : (
            <>
              <DataFilters
                activeTab={activeTab}
                reportsFilters={{
                  filterText,
                  setFilterText,
                  filterDateStart,
                  setFilterDateStart,
                  filterDateEnd,
                  setFilterDateEnd,
                  filterActivity,
                  setFilterActivity,
                  filterLocation,
                  setFilterLocation,
                  filterCity,
                  setFilterCity,
                }}
                poiFilters={{
                  searchText: poiSearchText,
                  setSearchText: setPoiSearchText,
                }}
                flockFilters={{
                  searchText: flockSearchText,
                  setSearchText: setFlockSearchText,
                }}
                townFilters={{
                  searchText: townSearchText,
                  setSearchText: setTownSearchText,
                }}
                onClearFilters={handleClearFilters}
              />

              {activeTab === "townStats" && (
                <div className="mb-4 flex items-start gap-2.5 rounded-xl bg-surface-warm px-4 py-3 font-body text-sm text-fg">
                  <Info size={16} className="mt-0.5 shrink-0 text-brand-primary" aria-hidden="true" />
                  <span>
                    These are official government numbers from the{" "}
                    <a
                      href="https://deportationdata.org/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-link underline"
                    >
                      Deportation Data Project (DDP)
                    </a>{" "}
                    &mdash; separate from the community reports LUCE verifies and shows on the map.
                  </span>
                </div>
              )}
              <div className="mb-3 flex items-center justify-between gap-3 max-md:flex-wrap">
                {activeTab === "townStats" ? (
                  <div className="flex items-center gap-4 max-md:w-full max-md:flex-col max-md:items-stretch max-md:gap-3">
                    <input
                      type="text"
                      aria-label="Search town"
                      placeholder="Search town"
                      value={townSearchText}
                      onChange={(e) => setTownSearchText(e.target.value)}
                      className="w-72 rounded-lg border border-line/50 bg-white px-3 py-2 text-[0.9em] focus:border-brand-primary focus:outline-none max-md:w-full"
                    />
                    <span className="font-bold text-fg">
                      {currentData.data.length} {currentData.data.length === 1 ? "town" : "towns"}
                    </span>
                  </div>
                ) : (
                  <span className="font-bold text-fg">
                    {currentData.data.length} {currentData.data.length === 1 ? "result" : "results"}
                  </span>
                )}
                <ExportButton
                  data={currentData.exportData as any}
                  filename={currentData.filename}
                  columns={currentData.columns as any}
                />
              </div>

              <DataTable
                columns={(currentData.columns as any).filter((col: any) => !col.exportOnly)}
                data={currentData.data as any}
                loading={currentData.loading}
                // Keyed by tab so each tab starts on its own default sort.
                key={activeTab}
                resetPageKey={tablePageKey}
                defaultSortKey={
                  activeTab === "reports"
                    ? "Date"
                    : activeTab === "logs"
                      ? "createdAt"
                      : activeTab === "townStats"
                        ? "detainers"
                        : undefined
                }
                defaultSortDirection={
                  activeTab === "reports" || activeTab === "logs" || activeTab === "townStats"
                    ? "desc"
                    : undefined
                }
                rowClassName={(row: any) => (row.Hidden ? hiddenRow : undefined)}
                mobileCard={activeTab === "reports" ? reportCard : undefined}
                itemLabel={activeTab === "reports" ? "reports" : "results"}
                mobileSortOptions={
                  activeTab === "reports"
                    ? reportSortOptions
                    : activeTab === "townStats"
                      ? townSortOptions
                      : undefined
                }
              />
            </>
          )}
        </div>
      </div>
    </>
  );
}
