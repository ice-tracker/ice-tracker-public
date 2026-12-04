"use client"; // Ensure this runs on the client side
import { useEffect, useState } from "react";
import Taskbar from "@/components/taskbar/Taskbar";

const gridItem =
  "relative flex h-62.5 flex-col items-center justify-center rounded-lg bg-surface-muted p-4 shadow-[0_2px_4px_rgba(0,0,0,0.1)]";

export default function StatisticsPage() {
  const [stats, setStats] = useState({
    totalEvents: 0,
    past24hrsEvents: 0,
    pastWeekEvents: 0,
  });

  useEffect(() => {
    async function fetchStats() {
      try {
        const response = await fetch("../api/stats"); // Call your new API route
        const data = await response.json();
        setStats(data);
      } catch (error) {
        console.error("Error fetching statistics:", error);
      }
    }
    fetchStats();
  }, []);

  return (
    <div>
      <Taskbar />
      <section className="p-8">
        <h1 className="mb-6 text-[2.5rem]">Statistics</h1>
        <div className="grid grid-cols-3 grid-rows-2 gap-4">
          <div className={gridItem}>
            <h2 className="absolute top-4 left-4 m-0 text-2xl">Total Reports:</h2>
            <div className="text-7xl text-fg">{stats.totalEvents}</div>
          </div>
          <div className={gridItem}>
            <h2 className="absolute top-4 left-4 m-0 text-2xl">
              Reports Within the Last 24 Hours:
            </h2>
            <div className="text-7xl text-fg">{stats.past24hrsEvents}</div>
          </div>
          <div className={gridItem}>
            <h2 className="absolute top-4 left-4 m-0 text-2xl">
              Reports Within the Last Week:
            </h2>
            <div className="text-7xl text-fg">{stats.pastWeekEvents}</div>
          </div>
        </div>
      </section>
    </div>
  );

  /*
            <div className={gridItem}>
            <h2 className="absolute top-4 left-4 m-0 text-2xl">Recent Common Location:</h2>
            <div className="text-7xl text-fg">CDS</div>
          </div>
          <div className={gridItem}>
            <h2 className="absolute top-4 left-4 m-0 text-2xl">Common Tactic:</h2>
            <div className="text-7xl text-fg">Use of Force</div>
          </div>
          <div className={gridItem}>
            <h2 className="absolute top-4 left-4 m-0 text-2xl">Trend Graph:</h2>
            <div className="text-7xl text-fg"></div>
          </div>
   */
}
