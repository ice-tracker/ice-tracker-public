import { purgeCache } from "@netlify/functions";

/**
 * Netlify CDN caching for the public map APIs.
 *
 * Netlify keeps a copy of a GET response that carries Netlify-CDN-Cache-Control
 * and hands that copy to later visitors without starting our server function or
 * querying the database. Each copy is labelled with a cache tag, so a write can
 * clear exactly the copies it made out of date.
 *
 * Netlify reads Netlify-CDN-Cache-Control and Netlify-Cache-Tag itself and strips
 * them before the response reaches the browser. The browser gets Cache-Control,
 * which tells it to ask again every time, so only Netlify's CDN holds a copy.
 */

export const CacheTag = {
  points: "points",
  poi: "poi",
  flock: "flock",
  census: "census",
  townStats: "town-stats",
} as const;

export type CacheTagName = (typeof CacheTag)[keyof typeof CacheTag];

/**
 * `fresh`: seconds a copy is served as it is.
 * `stale`: seconds after that during which the old copy is still served while
 * Netlify fetches a new one in the background. A request after both windows waits
 * for a new response.
 */
export type CacheLifetime = { fresh: number; stale: number };

/**
 * Reports. Every write purges them, so a hidden report leaves the map at once.
 * These numbers only matter if a purge fails: then a hidden report can stay
 * visible for up to fresh + stale seconds (6 minutes). Sulaf's suggested values.
 * Revisit `stale` once LUCE says how long a hidden report may stay visible.
 */
export const REPORTS_LIFETIME: CacheLifetime = { fresh: 60, stale: 300 };

/**
 * Census figures, town stats, cameras and places of interest. Public, rarely
 * changed, and purged when an admin adds a camera or place or the dev refresh runs.
 */
export const REFERENCE_LIFETIME: CacheLifetime = { fresh: 86_400, stale: 604_800 };

/** Headers for a public 200 response that Netlify's CDN may store. */
export function publicCacheHeaders(
  tag: CacheTagName,
  { fresh, stale }: CacheLifetime
): Record<string, string> {
  return {
    "Netlify-CDN-Cache-Control": `public, durable, s-maxage=${fresh}, stale-while-revalidate=${stale}`,
    "Netlify-Cache-Tag": tag,
    "Cache-Control": "public, max-age=0, must-revalidate",
  };
}

/** Headers for a response that must never be stored: admin views and errors. */
export const NO_STORE: Record<string, string> = {
  "Cache-Control": "private, no-store",
  "Netlify-CDN-Cache-Control": "no-store",
};

/**
 * Clears every cached copy that carries one of these tags.
 *
 * It never throws, so a failed purge cannot undo the database write before it.
 * It returns false when nothing was purged. The lifetimes above then limit how
 * long old data is served.
 *
 * Netlify allows two purges of the same tag every 5 seconds and answers 429 after
 * that. With retryOnRateLimit, the purge waits 5 seconds and tries once more. Hiding
 * a report uses it. Submissions don't: a bulk upload sends many in a row, and a new
 * report can wait for the copy to expire.
 */
export async function purgeTags(
  tags: CacheTagName[],
  { retryOnRateLimit = false }: { retryOnRateLimit?: boolean } = {}
): Promise<boolean> {
  // Netlify gives this token to deployed functions only. Running locally there is
  // no CDN copy to clear.
  if (!process.env.NETLIFY_PURGE_API_TOKEN) {
    console.warn(`[cache] no purge token, skipped purging ${tags.join(", ")}`);
    return false;
  }

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      await purgeCache({ tags });
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (retryOnRateLimit && attempt === 1 && message.includes("429")) {
        await new Promise((resolve) => setTimeout(resolve, 5_000));
        continue;
      }
      console.error(`[cache] purging ${tags.join(", ")} failed: ${message}`);
      return false;
    }
  }
  return false;
}
