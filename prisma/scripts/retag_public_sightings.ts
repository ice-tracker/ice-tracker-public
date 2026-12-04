/**
 * Re-tag stored public submissions that were saved as CreatedBy "LUCE".
 *
 * Why: GET /api/points turns CreatedBy === "LUCE" into the "Verified by LUCE"
 * badge. Until POST /api/submit started storing "Public" for them, the
 * anonymous sighting form fell through to the "LUCE" default, so every public
 * sighting stored before then would show as verified. Fixing the route only
 * protects new submissions; this script repairs the rows already stored.
 *
 * Which rows: the AuditLog "upload" row written for each submission records
 * how it arrived. A report is re-tagged when its upload came from the public
 * sighting form (source "sighting") or from nobody signed in (actorId null),
 * and its CreatedBy is still "LUCE". Hidden rows are included: hidden is
 * reversible, so they must be right too.
 *
 * What it cannot see: a report uploaded before the audit log existed has no
 * upload row, so nothing records how it arrived. The script counts the
 * "LUCE" rows in that position and prints their ids for a person to check;
 * it never guesses at them.
 *
 * Each change sets CreatedBy to "Public" and writes an AuditLog row (action
 * "retag", source "backfill") holding the pre-change snapshot, in one
 * transaction. The update only applies if CreatedBy is still "LUCE", so a
 * concurrent edit is skipped rather than overwritten.
 *
 * Usage (dry run by default; nothing is written without --apply):
 *
 *   npx tsx --env-file=.env prisma/scripts/retag_public_sightings.ts
 *   npx tsx --env-file=.env prisma/scripts/retag_public_sightings.ts --apply
 *
 * The database is DATABASE_URL. tsx does not read .env on its own, so pass
 * --env-file. To target another database, load its env file instead and
 * confirm its host:
 *
 *   npx tsx --env-file=.env.prod prisma/scripts/retag_public_sightings.ts
 *   npx tsx --env-file=.env.prod prisma/scripts/retag_public_sightings.ts \
 *     --apply --confirm-host <hostname printed by the dry run>
 *
 * --table test_report targets Test_Report. A Test_Report built by
 * sync_test_report.cjs copies CreatedBy from Report, so fix Report and re-run
 * that sync instead. Re-running is safe: re-tagged rows no longer say "LUCE".
 */
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";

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
    const uploads = await prisma.auditLog.findMany({
      where: { action: "upload", resource: table },
      select: { resourceId: true, source: true, actorId: true },
    });
    const uploaded = new Set<number>();
    const publicIds = new Set<number>();
    for (const u of uploads) {
      if (u.resourceId == null) continue;
      uploaded.add(u.resourceId);
      if (u.source === "sighting" || u.actorId == null) publicIds.add(u.resourceId);
    }

    const luceRows = await model.findMany({
      where: { CreatedBy: "LUCE" },
      orderBy: { id: "asc" },
    });
    const targets = luceRows.filter((r) => publicIds.has(r.id));
    const untraced = luceRows.filter((r) => !uploaded.has(r.id));

    console.log(
      `${luceRows.length} rows say CreatedBy "LUCE"; ` +
        `${targets.length} were public submissions and need re-tagging:`
    );
    for (const r of targets) {
      console.log(`  id ${r.id}  ${r.Date}  ${r.Activity}${r.Hidden ? "  (hidden)" : ""}`);
    }
    if (untraced.length) {
      console.log(
        `\n${untraced.length} "LUCE" rows have no upload record, so how they ` +
          `arrived is unknown. Left as they are; check them by hand if needed:\n  ` +
          untraced.map((r) => r.id).join(", ")
      );
    }
    if (!targets.length || !apply) {
      if (targets.length) console.log("\nDry run: nothing written. Re-run with --apply.");
      return;
    }

    const batchId = randomUUID();
    let done = 0;
    for (const r of targets) {
      const changed = await prisma.$transaction(async (tx) => {
        const txModel = (table === "report" ? tx.report : tx.test_Report) as typeof tx.report;
        const { count } = await txModel.updateMany({
          where: { id: r.id, CreatedBy: "LUCE" },
          data: { CreatedBy: "Public" },
        });
        if (count === 0) return false;
        await tx.auditLog.create({
          data: {
            action: "retag",
            resource: table,
            resourceId: r.id,
            batchId,
            source: "backfill",
            snapshot: r,
            reason:
              'Public submission stored as CreatedBy "LUCE", which showed it as ' +
              "Verified by LUCE",
          },
        });
        return true;
      });
      console.log(
        changed ? `  id ${r.id}: re-tagged "Public"` : `  id ${r.id}: changed since it was read, skipped`
      );
      if (changed) done++;
    }
    console.log(`\n${done} of ${targets.length} rows re-tagged. Audit batch ${batchId}.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
