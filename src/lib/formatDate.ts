// MM/DD/YYYY, the date format the map's report list and detail card show.
export function formatDate(dateStr: string) {
  if (!dateStr) return "";
  // If dateStr is in YYYY-MM-DD format, format it directly
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [year, month, day] = dateStr.split("-");
    return `${month}/${day}/${year}`;
  }
  // Fallback for other formats
  const d = new Date(dateStr);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${mm}/${dd}/${yyyy}`;
}
