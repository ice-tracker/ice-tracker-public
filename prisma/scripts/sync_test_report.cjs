/**
 * Refreshes the Test_Report staging table with a copy of Report.
 *
 * Input:  Report      (read only - never modified by this script)
 * Output: Test_Report (emptied and rebuilt)
 *
 * Why: local development reads Test_Report when USE_TEST_REPORT_TABLE=true, and
 * a thin sample makes the map look empty, hides clustering behaviour and hides
 * anything that only shows up at real row counts. This gives you a local site
 * that behaves like the real one while still writing nowhere near it.
 *
 * PRIVACY: the real Latitude/Longitude and the street Address are NOT copied.
 * Every row lands in Test_Report with Latitude/Longitude overwritten by
 * RandomLatitude/RandomLongitude and Address set to null, so the staging table
 * holds nothing a visitor could see and nothing identifying beyond it.
 *
 * Address is nulled rather than copied because nothing reads it from this table:
 * it exists on Report so /api/submit can geocode a submission into a point and
 * radius, and Test_Report is a disposable copy. Redacting rather than dropping
 * rows is what lets the table keep its full size for realistic local testing.
 *
 * This is deliberately unconditional. An opt-out would exist purely to put real
 * coordinates somewhere they are not needed.
 *
 * The backup this writes still goes to db-export/, gitignored, because it
 * captures Test_Report as it was - which may predate this redaction.
 *
 * Ids are preserved deliberately. RelReportID links related reports by id, and
 * on the current data 10 rows point at a row other than themselves; letting the
 * sequence assign fresh ids would silently repoint those at unrelated reports
 * and corrupt the Duplicates tab. The id sequence is reset afterwards so that
 * later inserts do not collide.
 *
 * Idempotent: re-run it whenever you want a fresh copy. The whole replace is one
 * transaction, so a mid-flight failure leaves Test_Report as it was.
 *
 * Usage: node prisma/scripts/sync_test_report.cjs [-DryRun true] [-DatabaseUrl ...]
 */

const fs = require("fs");
const path = require("path");
const Papa = require("papaparse");
const { PrismaClient } = require("@prisma/client");

const BACKUP_DIR = path.join(process.cwd(), "db-export");

function parseArgs(argv) {
  const result = {};

  for (let index = 2; index < argv.length; index += 2) {
    const key = argv[index];
    const value = argv[index + 1];

    if (!key || !key.startsWith("-")) {
      continue;
    }

    result[key.slice(1)] = value;
  }

  return result;
}

/**
 * Dump the rows we are about to destroy. Test_Report is not purely a copy of
 * Report - some rows only ever existed here, from local submissions - so a
 * refresh genuinely loses data unless it is saved first.
 */
function writeBackup(rows) {
  if (rows.length === 0) {
    console.log("  Test_Report is empty - nothing to back up");
    return null;
  }

  fs.mkdirSync(BACKUP_DIR, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const file = path.join(BACKUP_DIR, `Test_Report_${stamp}.csv`);

  fs.writeFileSync(file, Papa.unparse(rows), "utf8");
  console.log(`  backed up ${rows.length} existing rows -> ${path.relative(process.cwd(), file)}`);

  return file;
}

async function main() {
  const args = parseArgs(process.argv);
  const dryRun = String(args.DryRun ?? "").toLowerCase() === "true";

  const prisma = args.DatabaseUrl
    ? new PrismaClient({ datasources: { db: { url: args.DatabaseUrl } } })
    : new PrismaClient();

  try {
    const source = await prisma.report.findMany({ orderBy: { id: "asc" } });

    console.log(`Report:      ${source.length} rows (source, read only)`);

    if (source.length === 0) {
      throw new Error(
        "Report is empty. Refusing to replace Test_Report with nothing.",
      );
    }

    // Strip the real coordinates. RandomLatitude/RandomLongitude are what the
    // API serves, so after this Test_Report holds nothing the public cannot see.
    // For a report that was never displaced the two are already equal and this
    // is a no-op; only rows that were actually anonymised lose anything.
    const redacted = source.map((row) => ({
      ...row,
      Latitude: row.RandomLatitude,
      Longitude: row.RandomLongitude,
      Address: null,
    }));

    const displaced = source.filter(
      (row) =>
        row.Latitude !== row.RandomLatitude ||
        row.Longitude !== row.RandomLongitude,
    ).length;

    const withAddress = source.filter((row) => row.Address).length;
    console.log(
      `  redacting on copy: ${displaced} of ${source.length} rows were displaced ` +
        "by anonymisation and lose their true location here; " +
        `${withAddress} street addresses are dropped`,
    );

    if (dryRun) {
      const existing = await prisma.test_Report.count();
      console.log(
        `\n[dry run] would replace Test_Report's ${existing} rows with ${source.length} copied from Report`,
      );
      return;
    }

    // Everything that reads or destroys Test_Report happens inside ONE
    // transaction, behind a lock taken before the backup is read.
    //
    // Previously the backup was read outside the transaction and written to disk
    // before the DELETE began. A report submitted in that window — and /api/submit
    // writes here whenever USE_TEST_REPORT_TABLE=true — was deleted without ever
    // appearing in the backup. The window spanned a file write, so it was not
    // narrow.
    //
    // SHARE ROW EXCLUSIVE blocks INSERT/UPDATE/DELETE but still permits SELECT:
    // submissions wait the second or two this takes, while the site keeps
    // serving reads. Reading the rows after the lock guarantees the backup is
    // exactly the set the DELETE removes.
    //
    // The file is written inside the transaction deliberately. If that write
    // fails the transaction rolls back and nothing is destroyed, which is the
    // safe direction for the failure to point.
    await prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe(
          `LOCK TABLE "Test_Report" IN SHARE ROW EXCLUSIVE MODE`,
        );

        const existing = await tx.test_Report.findMany({
          orderBy: { id: "asc" },
        });
        console.log(`Test_Report: ${existing.length} rows (about to be replaced)`);

        const sourceLogIds = new Set(
          source.map((row) => row.LogID).filter(Boolean),
        );
        const onlyHere = existing.filter(
          (row) => !row.LogID || !sourceLogIds.has(row.LogID),
        );
        if (onlyHere.length > 0) {
          console.log(
            `  note: ${onlyHere.length} of those exist only in Test_Report ` +
              "(local submissions) and are not in Report - the backup is their only copy",
          );
        }

        writeBackup(existing);

        await tx.test_Report.deleteMany();
        await tx.test_Report.createMany({ data: redacted });
        // Ids were carried over, so the sequence is now behind the highest id
        // and the next insert would collide. Move it past the end.
        await tx.$queryRawUnsafe(
          `SELECT setval(pg_get_serial_sequence('"Test_Report"', 'id'), COALESCE((SELECT MAX(id) FROM "Test_Report"), 1))`,
        );
      },
      { timeout: 60000 },
    );

    const copied = await prisma.test_Report.count();
    const leaked = await prisma.test_Report.count({
      where: {
        NOT: { Latitude: { equals: prisma.test_Report.fields.RandomLatitude } },
      },
    });

    console.log(`\nTest_Report now holds ${copied} rows copied from Report.`);
    console.log(
      `Rows still carrying a real coordinate: ${leaked} (must be 0).`,
    );
    if (leaked > 0) {
      throw new Error(
        "Redaction failed: Test_Report still holds coordinates the public API withholds.",
      );
    }
    console.log(
      "Local dev reads this table when USE_TEST_REPORT_TABLE=true. Report was not modified.",
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(
    error instanceof Error ? error.stack || error.message : String(error),
  );
  process.exit(1);
});
