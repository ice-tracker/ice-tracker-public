/**
 * Which copy of each dataset is live: production or staging.
 *
 * Each dataset owns its own switch and they are deliberately independent — see
 * "Data sources: LUCE vs DDP vs Census" in CLAUDE.md. Staging a DDP release has
 * nothing to do with which LUCE reports are live, and one shared flag would mean
 * previewing one dataset silently swapped the other. Census has no switch at all.
 *
 * Both are compared against the exact string "true", so `=1` or `=yes` does
 * nothing. That is deliberate: these gate writes as well as reads, and a loose
 * truthiness check would turn a typo into a silent table switch.
 *
 * Centralised rather than repeated inline so the rename guard below exists once
 * instead of in each of the five LUCE routes.
 *
 * Named `usingX` rather than `useX` on purpose: eslint-plugin-react-hooks treats
 * any `use[A-Z]` function as a React Hook and rejects calling one inside an async
 * route handler, which is the only place these are ever called.
 */

/**
 * `USE_TEST_TABLE` was renamed to `USE_TEST_REPORT_TABLE`, because the old name
 * read as global while it only ever governed Report/Test_Report — which is
 * exactly how /api/town-stats once got wired into it by mistake.
 *
 * The rename is guarded rather than silent because the failure is invisible and
 * destructive. An environment still setting only the old name would leave the
 * new one undefined, fall through to `false`, and point LUCE at the production
 * `Report` table — and this flag gates POST /api/submit and PATCH
 * /api/reports/[id], so a staging site would begin writing real submissions into
 * production data. Throwing converts that into an immediate, obvious 500.
 *
 * Environment variables live outside this repo (each developer's own .env*, plus
 * the hosting provider's settings), so no code change can update them all. This
 * makes a missed one loud instead of costly. Safe to delete once every
 * environment has been migrated.
 */
function assertRenamedVariableIsNotStillSet(): void {
  if (
    process.env.USE_TEST_TABLE !== undefined &&
    process.env.USE_TEST_REPORT_TABLE === undefined
  ) {
    throw new Error(
      "USE_TEST_TABLE has been renamed to USE_TEST_REPORT_TABLE. This " +
        "environment still sets the old name, which no longer has any effect. " +
        "Continuing would silently point LUCE reads and writes at the " +
        "production Report table. Rename the variable in this environment's " +
        "configuration (see Environment Variables in CLAUDE.md)."
    );
  }
}

/** LUCE: `Test_Report` instead of `Report`. Does not affect DDP or Census. */
export function usingTestReportTable(): boolean {
  assertRenamedVariableIsNotStillSet();
  return process.env.USE_TEST_REPORT_TABLE === "true";
}

/** DDP: `Test_Arrest` / `Test_Detainer` instead of `Arrest` / `Detainer`. */
export function usingTestDdpTables(): boolean {
  return process.env.USE_TEST_DDP_TABLES === "true";
}
