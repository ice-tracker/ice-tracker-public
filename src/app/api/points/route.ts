import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/server/auth";
import { usingTestReportTable } from "@/lib/server/tables";
import {
  createDeterministicRandom,
  LEGACY_MISSING_LOCATION_RADIUS_MILES,
  applyFixedRadiusOffset,
} from "@/lib/server/anonymization";
import {
  CacheTag,
  NO_STORE,
  publicCacheHeaders,
  REPORTS_LIFETIME,
} from "@/lib/server/cache";

// Next.js must never cache this route itself. Only the public answer is cached,
// by Netlify's CDN, through the headers set in GET below.
export const dynamic = "force-dynamic";

// The public map and the admin Data page (?includeHidden=true) share this URL.
// Netlify's Next.js runtime leaves query parameters out of the cache key unless a
// response names them, so without this header an admin's request would be
// answered with the public copy. Every response from this route sends the same
// value, because Netlify keeps the Netlify-Vary of the first copy it stores.
const VARY_ON_INCLUDE_HIDDEN = { "Netlify-Vary": "query=includeHidden" };

function isLegacyMissingLocation(location: string | null | undefined): boolean {
  if (location === null || location === undefined) {
    return true;
  }

  return location.trim().toLowerCase() === "(empty)";
}

function buildDeterministicSeed(
  reportId: number,
  latitude: number,
  longitude: number
): string {
  const salt = process.env.ANONYMIZATION_SEED_SECRET || "default-anonymization";
  return `${salt}:${reportId}:${latitude}:${longitude}`;
}

// Address is deliberately absent from the select above and from everything this
// route returns. It used to be sent for every report whose `Sec` flag was unset,
// which masked exactly 1 row of 530 - so whether a home address reached the
// public depended on someone remembering to tick a box, and the default was to
// publish it. A precise address is withheld by default now; `City` is returned
// instead and is what the map sidebar and the filter use.
//
// The column stays in the database: /api/submit needs it to geocode a submission
// into a point and radius. It simply never leaves the server.
function stripRealCoordinates<T extends { Latitude: number; Longitude: number }>(
  report: T
): Omit<T, "Latitude" | "Longitude"> {
  const safeReport = { ...report };
  delete (safeReport as { Latitude?: number }).Latitude;
  delete (safeReport as { Longitude?: number }).Longitude;
  return safeReport;
}

// Everything LUCE submits is verified by its trained verifiers, so the badge
// keys off CreatedBy. The client gets the boolean, not the CreatedBy value
// itself, which can name the uploading org.
function withVerified<T extends { CreatedBy: string }>(
  report: T
): Omit<T, "CreatedBy"> & { Verified: boolean } {
  const { CreatedBy, ...rest } = report;
  return { ...rest, Verified: CreatedBy === "LUCE" };
}

// Handles GET requests to fetch verified reports.A JSON response containing the reports or an error message.
//
// Hidden reports (Report.Hidden — flipped by PATCH /api/reports/[id]) are
// filtered out here, in the database query, so they are never serialized at all.
// Signed-in admins can ask for them back with ?includeHidden=true, which is
// checked against requireAdmin(); for anyone else the flag is silently ignored
// rather than erroring, so an expired session degrades to the public view
// instead of a broken page.
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  // Any includeHidden at all, "true" or not and admin or not, gets an answer that
  // is never stored. Only the plain public request is cached.
  const askedForHidden = searchParams.has("includeHidden");

  try {
    let includeHidden = false;
    if (searchParams.get("includeHidden") === "true") {
      const admin = await requireAdmin();
      includeHidden = admin.ok;
    }

    const query = {
      select: {
        id: true,
        LogID: true,
        Date: true,
        Latitude: true,
        Longitude: true,
        Time: true,
        Location: true,
        Activity: true,
        Sec: true,
        Description: true,
        Cars: true,
        Tactic: true,
        RelReportID: true,
        Agents: true,
        Radius: true,
        RandomLatitude: true,
        RandomLongitude: true,
        TotalPopulation: true,
        OnlyStreet: true,
        StreetGeom: true,
        City: true,
        NumAbducted: true,
        Hidden: true,
        CreatedBy: true,
      },
      ...(includeHidden ? {} : { where: { Hidden: false } }),
    };

    // Table selection uses USE_TEST_REPORT_TABLE, consistent with the write/admin paths
    // (/api/submit, /api/reports/*) and /api/luce-area-stats — so reads and writes
    // never disagree about which table is live. (Previously keyed off NODE_ENV.)
    const useTestTable = usingTestReportTable();
    const reports = useTestTable
      ? await prisma.test_Report.findMany(query)
      : await prisma.report.findMany(query);

    const processedReports = reports.map(withVerified).map((report) => {
        const shouldAnonymizeLegacy = isLegacyMissingLocation(report.Location);

        if (!shouldAnonymizeLegacy) {
          return stripRealCoordinates(report);
        }

        const deterministicRandom = createDeterministicRandom(
          buildDeterministicSeed(report.id, report.Latitude, report.Longitude)
        );

        const anonResult = applyFixedRadiusOffset(
          report.Longitude,
          report.Latitude,
          LEGACY_MISSING_LOCATION_RADIUS_MILES,
          deterministicRandom
        );

        const safeReport = stripRealCoordinates(report);

        return {
          ...safeReport,
          Sec: true,
          RandomLatitude: anonResult.randomLat,
          RandomLongitude: anonResult.randomLon,
          Radius: anonResult.radius,
          TotalPopulation: 0,
        };
    });

    const headers = askedForHidden
      ? { ...VARY_ON_INCLUDE_HIDDEN, ...NO_STORE }
      : { ...VARY_ON_INCLUDE_HIDDEN, ...publicCacheHeaders(CacheTag.points, REPORTS_LIFETIME) };

    return NextResponse.json(processedReports, { status: 200, headers });
  } catch (error) {
    // Error handling
    console.error("Error fetching reports:", error);

    if (error instanceof Error) {
      return new NextResponse(
        JSON.stringify({
          message: "Failed to fetch reports due to a server error.",
          error: error.message, // Exposing error.message for debugging. Consider removing in production.
        }),
        {
          status: 500, // HTTP status code for Internal Server Error
          headers: {
            "Content-Type": "application/json", // Ensure the client knows the response is JSON
            ...VARY_ON_INCLUDE_HIDDEN,
            ...NO_STORE, // an error must never be cached
          },
        }
      );
    } else {
      return new NextResponse(
        JSON.stringify({
          message: "An unknown error occurred while processing your request.",
        }),
        {
          status: 500,
          headers: {
            "Content-Type": "application/json",
            ...VARY_ON_INCLUDE_HIDDEN,
            ...NO_STORE,
          },
        }
      );
    }
  }
}
