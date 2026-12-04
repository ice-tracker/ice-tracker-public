/**
 * Re-anonymize stored reports that should have been displaced but weren't.
 *
 * Why: coordinates are displaced once, at submit time, and stored. Until the
 * isSensitiveLocation() fix, the check needed an exact match, so a compound
 * value like "Parking Lot (Residential)" was stored with RandomLatitude /
 * RandomLongitude equal to the real coordinates, and published. Fixing the
 * check only protects new submissions; this script repairs the rows already
 * stored.
 *
 * A row is repaired when, under the current isSensitiveLocation():
 *   - its Location is sensitive,
 *   - it is not OnlyStreet (those are drawn as a street, never displaced),
 *   - and its public coordinates still equal its real ones.
 * Hidden rows are included: hidden is reversible, so they must be safe too.
 *
 * For each, it runs the same processPoint() as POST /api/submit, then writes
 * the new RandomLatitude/RandomLongitude/Radius/TotalPopulation and Sec=true,
 * plus an AuditLog row (action "anonymize") holding the pre-change snapshot,
 * in one transaction. The update only applies if the row is unchanged since it
 * was read, so a concurrent edit is skipped rather than overwritten.
 *
 * Usage (dry run by default; nothing is written without --apply):
 *
 *   npx tsx --env-file=.env prisma/scripts/backfill_sensitive_locations.ts
 *   npx tsx --env-file=.env prisma/scripts/backfill_sensitive_locations.ts --apply
 *
 * The database is DATABASE_URL. tsx does not read .env on its own, so pass
 * --env-file; without it the script stops with "DATABASE_URL is not set". To
 * target another database, load its env file instead and confirm its host:
 *
 *   npx tsx --env-file=.env.prod prisma/scripts/backfill_sensitive_locations.ts
 *   npx tsx --env-file=.env.prod prisma/scripts/backfill_sensitive_locations.ts \
 *     --apply --confirm-host <hostname printed by the dry run>
 *
 * Re-running is safe: repaired rows no longer match, so a second run finds
 * nothing. Coordinates are never printed.
 *
 * Test_Report caveat: a Test_Report built by sync_test_report.cjs has
 * Latitude = RandomLatitude on every row, so every sensitive row matches here,
 * including ones already displaced. Fix Report, then re-run that sync instead.
 */
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import {
  isSensitiveLocation,
  processPoint,
  MIN_POPULATION,
} from "@/lib/server/anonymization";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
}

async function main() {
  const apply = process.argv.includes("--apply");
  const table = (arg("--table") ?? "report").toLowerCase();
  if (table !== "report" && table !== "test_report") {
    throw new Error(`--table must be "report" or "test_report", got "${table}"`);
  }

  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const host = new URL(url).hostname;
  const isLocal = LOCAL_HOSTS.has(host);

  console.log(`Database host: ${host}${isLocal ? " (local)" : ""}`);
  console.log(`Table:         ${table === "report" ? "Report" : "Test_Report"}`);
  console.log(`Mode:          ${apply ? "APPLY" : "dry run"}\n`);
  if (table === "test_report") {
    console.log(
      "Note: if Test_Report was built by sync_test_report.cjs, its Latitude equals\n" +
        "RandomLatitude on every row, so already-displaced rows match too. Fix Report\n" +
        "and re-run that sync instead of applying here.\n"
    );
  }

  if (apply && !isLocal && arg("--confirm-host") !== host) {
    throw new Error(
      `Refusing to write to non-local host "${host}". ` +
        `Re-run with --confirm-host ${host} if this is intended.`
    );
  }

  const prisma = new PrismaClient({ datasources: { db: { url } } });
  // Report and Test_Report have identical columns; the delegates differ only
  // in name, so pick one and use it through a common shape.
  const model = (table === "report" ? prisma.report : prisma.test_Report) as typeof prisma.report;

  try {
    const candidates = await model.findMany({ where: { OnlyStreet: false } });
    const targets = candidates.filter(
      (r) =>
        isSensitiveLocation(r.Location) &&
        r.RandomLatitude === r.Latitude &&
        r.RandomLongitude === r.Longitude
    );

    console.log(`${candidates.length} rows checked, ${targets.length} need re-anonymizing:`);
    for (const r of targets) {
      console.log(`  id ${r.id}  ${JSON.stringify(r.Location)}${r.Hidden ? "  (hidden)" : ""}`);
    }
    if (!targets.length || !apply) {
      if (targets.length) console.log("\nDry run: nothing written. Re-run with --apply.");
      return;
    }

    const batchId = randomUUID();
    let done = 0;
    for (const r of targets) {
      const result = await processPoint(r.Longitude, r.Latitude, MIN_POPULATION);
      const changed = await prisma.$transaction(async (tx) => {
        const txModel = (table === "report" ? tx.report : tx.test_Report) as typeof tx.report;
        const { count } = await txModel.updateMany({
          where: {
            id: r.id,
            RandomLatitude: r.Latitude,
            RandomLongitude: r.Longitude,
          },
          data: {
            RandomLatitude: result.randomLat,
            RandomLongitude: result.randomLon,
            Radius: result.radius,
            TotalPopulation: result.total_population,
            Sec: true,
          },
        });
        if (count === 0) return false;
        await tx.auditLog.create({
          data: {
            action: "anonymize",
            resource: table,
            resourceId: r.id,
            batchId,
            source: "backfill",
            snapshot: r,
            reason:
              "Location contains a sensitive word but was stored un-displaced " +
              "(exact-match isSensitiveLocation, fixed)",
          },
        });
        return true;
      });
      console.log(
        changed
          ? `  id ${r.id}: displaced within ${result.radius} mi (population ${result.total_population})`
          : `  id ${r.id}: changed since it was read, skipped`
      );
      if (changed) done++;
    }
    console.log(`\n${done} of ${targets.length} rows re-anonymized. Audit batch ${batchId}.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
