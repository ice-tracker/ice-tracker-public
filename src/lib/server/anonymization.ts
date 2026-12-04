import { SENSITIVE_LOCATION_TYPES } from "@/constants/incident";

export const MIN_POPULATION = 500;
export const LEGACY_MISSING_LOCATION_RADIUS_MILES = 0.15;

export interface ProcessPointResult {
  randomLat: number;
  randomLon: number;
  radius: number;
  total_population: number;
}

interface WorldPopStatsResponse {
  data: {
    total_population: number;
  };
}

interface ProcessPointOptions {
  randomFn?: () => number;
  retryDelayMs?: number;
}

/**
 * Whether a report's Location should have its coordinates displaced.
 *
 * Location is free text (31 distinct values in production), so this matches
 * sensitive *words* anywhere in the value rather than the whole string:
 * "Parking Lot (Residential)", "Apartment Complex" and "Home/Workplace" are all
 * sensitive. An exact match used to miss compound values like these and
 * publish their real coordinates.
 *
 * Whole words, not substrings, so "Homeland Security" does not match "home".
 * A trailing "s" is stripped so plurals ("Homes", "Residences") match too.
 *
 * Once the LUCE (Damocles) API lands (docs/luce-api-design.md), this changes:
 * - Sensitivity comes from the explicit `sensitive` flag served by
 *   `GET /enums`, replacing SENSITIVE_LOCATION_TYPES and this word matching.
 * - `location_type` is an array of slugs ("check all that apply"), so an
 *   incident is sensitive if *any* selected type is.
 * - Unknown values flip to fail-closed: an unrecognised slug, or `/enums`
 *   being unreachable, means "sensitive". Here an unrecognised value still
 *   means "public", because treating every unknown free-text value as
 *   sensitive would displace courthouses and streets too.
 * - LUCE computes displacement itself (`jitter_lat`/`jitter_lng`/`radius`),
 *   so for API-sourced incidents this check and processPoint() stop running.
 *   They stay for non-LUCE imports and our own sighting form.
 */
export function isSensitiveLocation(location: string | null | undefined): boolean {
  if (!location) return false;
  const words = location.toLowerCase().split(/[^a-z]+/);
  return words.some(
    (word) =>
      SENSITIVE_LOCATION_TYPES.has(word) ||
      (word.endsWith("s") && SENSITIVE_LOCATION_TYPES.has(word.slice(0, -1)))
  );
}

function generateCirclePolygon(
  centerLat: number,
  centerLon: number,
  radiusMiles: number
): [number, number][] {
  const sides = 16;
  const coords: [number, number][] = [];
  const earthRadiusMiles = 3958.8;

  for (let i = 0; i < sides; i++) {
    const angle = (2 * Math.PI * i) / sides;
    const dLat =
      (radiusMiles / earthRadiusMiles) * (180 / Math.PI) * Math.sin(angle);
    const dLon =
      (radiusMiles /
        (earthRadiusMiles * Math.cos((Math.PI * centerLat) / 180))) *
      (180 / Math.PI) *
      Math.cos(angle);

    coords.push([centerLon + dLon, centerLat + dLat]);
  }

  coords.push(coords[0]);
  return coords;
}

async function getPopulationStatsCircle(
  centerLat: number,
  centerLon: number,
  radiusMiles: number
): Promise<WorldPopStatsResponse> {
  const year = 2020;
  const circleCoords = generateCirclePolygon(centerLat, centerLon, radiusMiles);
  const geojson = {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: {
          type: "Polygon",
          coordinates: [circleCoords],
        },
      },
    ],
  };

  const url = "https://api.worldpop.org/v1/services/stats";
  const params = new URLSearchParams({
    dataset: "wpgppop",
    year: year.toString(),
    geojson: JSON.stringify(geojson),
    runasync: "false",
  });

  const response = await fetch(`${url}?${params.toString()}`);
  if (!response.ok) {
    throw new Error(`Error: ${response.status} ${await response.text()}`);
  }

  return response.json();
}

function sleep(ms: number) {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function applyFixedRadiusOffset(
  longitude: number,
  latitude: number,
  radiusMiles: number,
  randomFn: () => number = Math.random
): { randomLat: number; randomLon: number; radius: number } {
  const milesPerDegreeLat = 69.0;
  const milesPerDegreeLon = 69.0 * Math.cos((latitude * Math.PI) / 180);
  const angle = randomFn() * 2 * Math.PI;
  const distance = radiusMiles * Math.sqrt(randomFn());
  const offsetLat = (distance * Math.sin(angle)) / milesPerDegreeLat;
  const offsetLon = (distance * Math.cos(angle)) / milesPerDegreeLon;
  return {
    randomLat: latitude + offsetLat,
    randomLon: longitude + offsetLon,
    radius: radiusMiles,
  };
}

export async function processPoint(
  longitude: number,
  latitude: number,
  population: number,
  options: ProcessPointOptions = {}
): Promise<ProcessPointResult> {
  const { randomFn = Math.random, retryDelayMs = 250 } = options;
  const radii = [0.15, 0.5, 1.5];

  for (const radius of radii) {
    try {
      const { randomLat, randomLon } = applyFixedRadiusOffset(longitude, latitude, radius, randomFn);
      const stats = await getPopulationStatsCircle(randomLat, randomLon, radius);

      if (stats.data.total_population < population) {
        await sleep(retryDelayMs);
        continue;
      }

      return {
        randomLat,
        randomLon,
        radius,
        total_population: stats.data.total_population,
      };
    } catch (error) {
      console.error("processPoint error:", error);
      await sleep(retryDelayMs);
    }
  }

  const fallbackRadius = 2.0;
  const { randomLat, randomLon } = applyFixedRadiusOffset(longitude, latitude, fallbackRadius, randomFn);

  return {
    randomLat,
    randomLon,
    radius: fallbackRadius,
    total_population: 0,
  };
}

function xmur3(str: string) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return function hash() {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return h >>> 0;
  };
}

function mulberry32(seed: number) {
  return function random() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createDeterministicRandom(seedInput: string): () => number {
  const seedFactory = xmur3(seedInput);
  return mulberry32(seedFactory());
}
