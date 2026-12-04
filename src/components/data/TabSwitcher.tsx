"use client";

import React from "react";
import { TabType } from "@/types/data";

// Underlined tabs with a count pill, per the Figma data page. The active tab
// gets the orange underline the header nav uses for the current page.
// Phones (<= 768px) get rounded pills in a sideways-scrolling row instead.
const tabButton =
  "relative -mb-px flex shrink-0 cursor-pointer items-center gap-2 rounded-none border-0 border-b-[3px] bg-transparent px-4 py-2.5 text-[0.95em] whitespace-nowrap transition-colors duration-200 hover:bg-surface-subtle max-md:mb-0 max-md:rounded-full max-md:border-b-0 max-md:px-4 max-md:py-2 max-md:text-[0.85em] max-md:font-bold";
const tabActive =
  "border-accent-orange font-bold text-brand-primary max-md:bg-brand-primary max-md:text-white max-md:hover:bg-brand-primary-hover";
const tabInactive =
  "border-transparent font-medium text-fg-muted hover:text-brand-primary max-md:bg-brand-primary-light max-md:text-fg max-md:hover:bg-surface-muted";

interface TabSwitcherProps {
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
  showLogs?: boolean;
  showDuplicates?: boolean;
  /** Shown in a pill beside each tab's label; omitted tabs get no pill. */
  counts?: Partial<Record<TabType, React.ReactNode>>;
}

const baseTabs: { key: TabType; label: string }[] = [
  { key: "reports", label: "Reports" },
  { key: "poi", label: "Places of Interest" },
  { key: "flock", label: "Flock Cameras" },
  { key: "townStats", label: "Deportation Statistics" },
];

const TabSwitcher: React.FC<TabSwitcherProps> = ({
  activeTab,
  setActiveTab,
  showLogs,
  showDuplicates,
  counts,
}) => {
  let tabs = baseTabs;
  if (showDuplicates) tabs = [...tabs, { key: "duplicates" as TabType, label: "Duplicates" }];
  if (showLogs) tabs = [...tabs, { key: "logs" as TabType, label: "Logs" }];

  return (
    <div
      role="tablist"
      className="mb-5 flex w-full gap-1 overflow-x-auto overflow-y-hidden border-b border-surface-muted max-md:mb-4 max-md:gap-2 max-md:border-b-0 max-md:[scrollbar-width:none]"
    >
      {tabs.map((tab) => {
        const active = activeTab === tab.key;
        const count = counts?.[tab.key];
        return (
          <button
            key={tab.key}
            role="tab"
            aria-selected={active}
            className={`${tabButton} ${active ? tabActive : tabInactive}`}
            onClick={() => setActiveTab(tab.key)}
            type="button"
          >
            {tab.label}
            {count !== undefined && count !== null && (
              <span
                className={`rounded-full px-2 py-0.5 text-[0.75em] font-bold max-md:hidden ${
                  active ? "bg-brand-primary text-white" : "bg-surface-muted text-fg-muted"
                }`}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

export default TabSwitcher;
