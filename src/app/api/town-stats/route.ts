import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import prisma from "@/lib/prisma";
import { usingTestDdpTables } from "@/lib/server/tables";
import {
  CacheTag,
  NO_STORE,
  publicCacheHeaders,
  REFERENCE_LIFETIME,
} from "@/lib/server/cache";

interface SiteMapping {
  site_name: string;
  mapped_town: string | null;
  confidence: number;
}

export async function GET() {
  try {
    // 1. Fetch per-date grouped data (no date filtering — client handles that)
    //
    // Staging selection uses USE_TEST_DDP_TABLES, which is DDP's own switch and
    // deliberately NOT the LUCE one. USE_TEST_REPORT_TABLE means "Test_Report instead
    // of Report" and nothing else; reusing it here would have meant previewing a
    // DDP release silently swapped the map's LUCE dots too — a side effect with
    // no relationship to the task, on the datasets this project is most careful
    // to keep apart. Census sets the same precedent by opting out entirely.
    //
    // Set it to preview a release loaded by `process_ddp.py --test` before it
    // replaces the live figures. The delegate is not hoisted into a variable
    // because Prisma's generated types don't unify the two.
    const useTestDdp = usingTestDdpTables();
    const [arrestsGrouped, detainersGrouped] = await Promise.all([
      useTestDdp
        ? prisma.test_Arrest.groupBy({
            by: ["ApprehensionSiteLandmark", "ApprehensionDate"],
            _count: { _all: true },
          })
        : prisma.arrest.groupBy({
            by: ["ApprehensionSiteLandmark", "ApprehensionDate"],
            _count: { _all: true },
          }),
      useTestDdp
        ? prisma.test_Detainer.groupBy({
            by: ["FacilityCity", "Date"],
            _count: { _all: true },
          })
        : prisma.detainer.groupBy({
            by: ["FacilityCity", "Date"],
            _count: { _all: true },
          }),
    ]);

    // 2. Read site_town_map.json
    const publicDir = path.join(process.cwd(), "public", "files");
    const mapRaw = fs.readFileSync(
      path.join(publicDir, "site_town_map.json"),
      "utf-8"
    );
    const siteMappings: SiteMapping[] = JSON.parse(mapRaw);

    const siteToTown: Record<string, string> = {};
    for (const entry of siteMappings) {
      if (entry.mapped_town) {
        siteToTown[entry.site_name.toUpperCase()] = entry.mapped_town.toUpperCase();
      }
    }

    // 3. Map to town + date records for client-side filtering
    const arrests: { town: string; date: string; count: number }[] = [];
    for (const group of arrestsGrouped) {
      if (!group.ApprehensionSiteLandmark) continue;
      const town = siteToTown[group.ApprehensionSiteLandmark.toUpperCase()];
      if (town) {
        arrests.push({
          town,
          date: group.ApprehensionDate,
          count: group._count._all,
        });
      }
    }

    // 4. Detainers map on FacilityCity directly — there is no landmark to
    //    resolve — but ICE types that field by hand, so it arrives full of
    //    Boston neighbourhoods ("DORCHESTER"), villages ("NORTH BILLERICA")
    //    and misspellings ("SAUGAS"). None of those is a TOWN in towns.json,
    //    so before this mapping those rows were *stranded*: emitted here, then
    //    accumulated by MapSection into townStats under a key nothing ever
    //    reads. Not rejected — just permanently invisible. On the September
    //    2026 release that was 872 of 11,977 Massachusetts detainers.
    //
    //    Unlike arrests, unresolved values are still passed through rather than
    //    dropped, because checking would mean parsing towns.json — the full
    //    boundary GeoJSON — on every request. They stay stranded exactly as
    //    before, so nothing regresses; they simply are not rescued.
    const aliasRaw = fs.readFileSync(
      path.join(publicDir, "city_town_aliases.json"),
      "utf-8"
    );
    const cityAliases: Record<string, string> = Object.fromEntries(
      Object.entries(
        (JSON.parse(aliasRaw) as { aliases: Record<string, string> }).aliases
      ).map(([from, to]) => [from.toUpperCase(), to.toUpperCase()])
    );

    const detainers: { town: string; date: string; count: number }[] = [];
    for (const group of detainersGrouped) {
      if (!group.FacilityCity) continue;
      const city = group.FacilityCity.trim().toUpperCase();
      detainers.push({
        town: cityAliases[city] ?? city,
        date: group.Date,
        count: group._count._all,
      });
    }

    // Arrest and detainer data change only when a DDP release is imported, which
    // happens outside the app. After an import, a redeploy clears this copy at once.
    return NextResponse.json(
      { arrests, detainers },
      { headers: publicCacheHeaders(CacheTag.townStats, REFERENCE_LIFETIME) }
    );
  } catch (error) {
    console.error("Error computing town stats:", error);
    return NextResponse.json(
      { error: "Failed to compute town stats" },
      { status: 500, headers: NO_STORE }
    );
  }
}
