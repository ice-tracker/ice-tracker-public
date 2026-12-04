// Loads public/files/towns.json once per page and shares it.
// useTownBoundaries (filters) and OLMap (map outlines) both need it.
let townsPromise: Promise<object> | null = null;

export function loadTownsGeoJSON(): Promise<object> {
  if (!townsPromise) {
    townsPromise = fetch("/files/towns.json")
      .then((res) => {
        if (!res.ok) throw new Error(`towns.json HTTP ${res.status}`);
        return res.json();
      })
      .catch((err) => {
        townsPromise = null; // allow a retry instead of caching the failure forever
        throw err;
      });
  }
  return townsPromise;
}
