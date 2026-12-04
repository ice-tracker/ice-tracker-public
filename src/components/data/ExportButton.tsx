"use client";

import React from "react";
import Papa from "papaparse";
import { Download } from "lucide-react";

interface ExportButtonProps {
  data: any[];
  filename: string;
  // `noExport` marks a UI-only column (an action control, say) that has no
  // meaningful cell value and so would export as a blank column.
  columns: { key: string; header: string; noExport?: boolean }[];
}

const ExportButton: React.FC<ExportButtonProps> = ({ data, filename, columns }) => {
  const handleExport = () => {
    if (!data || data.length === 0) {
      return;
    }

    const sensitiveLocations = new Set(["Home", "Workplace", "home", "workplace"]);

   const isReports = filename.startsWith("reports");
   const exportData = data.map((row) => {
    const exportRow = { ...row };

    if (isReports) {
      // Always use randomized coordinates in exports to protect privacy.
      exportRow.Latitude = row.RandomLatitude;
      exportRow.Longitude = row.RandomLongitude;
    }
    const excludeKeys = new Set(
      isReports ? ["Address", "RandomLatitude", "RandomLongitude"] : []
    );

    const obj: Record<string, any> = {};
    columns.forEach((col) => {
      if (col.noExport || excludeKeys.has(col.key)) return;
      obj[col.header] = exportRow[col.key] ?? "";  
    });

    return obj;
  });

    //Sort data by date by default.
    const sortedData = [...exportData].sort((a, b) => {
      const dateA = new Date(a["Date"] ?? "").getTime();
      const dateB = new Date(b["Date"] ?? "").getTime();
        return dateB - dateA;
    });

    const csv = Papa.unparse(sortedData);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${filename}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <button
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-[1.5px] border-brand-primary bg-white px-4 py-2 text-[0.9em] font-semibold text-brand-primary transition-colors duration-200 ease-[ease] hover:enabled:bg-brand-primary-light disabled:cursor-not-allowed disabled:border-line disabled:text-line"
      onClick={handleExport}
      type="button"
      disabled={!data || data.length === 0}
    >
      <Download size={15} aria-hidden="true" /> Export CSV
    </button>
  );
};

export default ExportButton;
