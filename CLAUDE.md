# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev       # Next.js dev server with Turbopack
npm run build     # Type-check, generate Prisma client, and compile
npm run lint      # ESLint check
npm start         # Production server
```

There is no test suite. TypeScript is configured with `"strict": false`.

After any schema change, run:
```bash
npx prisma generate   # Regenerates the Prisma client
npx prisma migrate dev --name <migration-name>  # Creates a new migration
```

## Architecture

**ice-tracker** is a Next.js 16 (App Router) + PostgreSQL application for crowdsourced reporting of ICE enforcement activity in Massachusetts. The key design concern is **privacy**: real coordinates for sensitive locations are never exposed to the client.

### Route Map

| Route | Purpose |
|---|---|
| `/` | Interactive OpenLayers map (main view) |
| `/report` | Multi-form submission (sighting, verified arrest, bulk CSV upload) |
| `/data` | Filterable/sortable data table with CSV export |
| `/statistics` | Town-level aggregate stats and choropleth map |
| `/api/submit` | `POST` — create reports; enforces deduplication and anonymization; writes audit log |
| `/api/points` | `GET` — all *visible* reports (anonymized coordinates only). Admin-only `?includeHidden=true` also returns hidden ones |
| `/api/reports/[id]` | `PATCH` — toggle a report's visibility (`{ hidden, reason? }`); requires signed-in session; writes audit log atomically. **There is no delete route** — see Report visibility |
| `/api/reports/duplicates` | `GET` — exact/related duplicate report groups for the admin review tab (admin-only) |
| `/api/logs` | `GET` — audit log entries (admin-only: requires signed-in session) |
| `/api/poi` | `GET` — Places of Interest (courts, detention centers, etc.); `POST` — creates a new POI row (admin-only) |
| `/api/flock` | `GET` — Flock Security LPR camera locations; `POST` — creates a new Flock camera row (admin-only) |
| `/api/town-stats` | `GET` — **DDP** arrest/detainer counts by town (Deportation Data Project; feeds the choropleth + "Town-Level Stats" toggle) |
| `/api/luce-area-stats` | `GET` — **LUCE** report counts for a town/county, broken down by `Activity` + total `NumAbducted`; query params `town` \| `county` (one required), optional `dateStart`/`dateEnd` (`YYYY-MM-DD`). Point-in-polygon over `towns.json` using anonymized coords (matches the map dots); returns aggregate counts only |
| `/api/census-population` | `GET` — **Census** population estimates: `{ year, cities, counties }`, keyed by UPPERCASE place name. Newest loaded vintage; 404 if none. Feeds the Population tile in the sidebar's DDP view |
| `/api/geocode` | `GET` — reverse geocoding via Google Maps API |
| `/api/road-geometry` | `GET` — street-level geometry for OnlyStreet reports |
| `/api/valid-access-code` | `POST` — validates bulk-upload access codes |

### Admin gate

Any signed-in Clerk user is treated as an admin. There is no separate role or permission check. Server-side enforcement lives in `src/lib/server/auth.ts` via two helpers:

- `requireAdmin()` — returns `{ ok, userId, email }` or `{ ok: false, status: 401 }`. Used in `PATCH /api/reports/[id]`, `GET /api/logs`, `GET /api/reports/duplicates`, `POST /api/poi`, `POST /api/flock`, and — for the `?includeHidden=true` flag only — `GET /api/points`.
- `getOptionalActor()` — returns `{ userId }` (null for anonymous). Used in `POST /api/submit` to attribute uploads.

Client-side, `useUser().isSignedIn` from `@clerk/nextjs` controls whether the Visibility column and Logs tab are rendered.

### Audit log (`AuditLog` table)

Every successful upload and every visibility change writes a row to `AuditLog`. Key fields:

| Field | Meaning |
|---|---|
| `action` | `"upload"`, `"hide"`, or `"unhide"`; `"anonymize"` when `prisma/scripts/backfill_sensitive_locations.ts` re-displaces a stored report; `"retag"` when `prisma/scripts/retag_public_sightings.ts` changes a public submission's `CreatedBy` from `"LUCE"` to `"Public"`. `"delete"` appears only on rows written before hiding replaced deletion |
| `resource` | `"report"` or `"test_report"` (respects `USE_TEST_REPORT_TABLE`) |
| `resourceId` | The `Report.id` at time of action |
| `actorId` | Clerk `userId`; `null` for anonymous public uploads |
| `actorEmail` | Email captured at action time |
| `batchId` | UUID shared across all rows of one bulk-upload session |
| `source` | `"single"` / `"bulk"` / `"sighting"` / `"verified"`, or `"backfill"` for `"anonymize"` and `"retag"` rows |
| `snapshot` | Full JSON copy of the row as it stood *before* the action |

The Logs tab on the `/data` dashboard shows this table and is only visible/accessible to signed-in users.

### Anonymization (`src/lib/server/anonymization.ts`)

The most critical piece of backend logic. When a report's `Location` is sensitive, the real coordinates are displaced to a nearby populated area before being stored. "Sensitive" is decided by `isSensitiveLocation()` against `SENSITIVE_LOCATION_TYPES` in `src/constants/incident.ts` (home, workplace, apartment, apartments, residence, residential); read the function for the exact matching rule rather than restating it here. `OnlyStreet` reports skip displacement, and the same check sets the `Sec` flag. The radius ladder is 0.15 mi → 0.5 mi → 1.5 mi → 2.0 mi, each checked against the WorldPop API for ≥500 population. The API always returns `RandomLatitude`/`RandomLongitude` and never the real `Latitude`/`Longitude`.

There are actually two distinct jitter mechanisms — worth not conflating:

- **At submission time** (`POST /api/submit` → `processPoint()`), the offset uses plain `Math.random()` (no seed at all) and is computed once, then persisted permanently into `RandomLatitude`/`RandomLongitude`. It is not reproducible — only the stored result survives. This is the path almost all reports take.
- **At read time, legacy-only** (`GET /api/points`, for old rows with no location, i.e. `Location === "(empty)"`), the offset is computed fresh on *every request* via `createDeterministicRandom()`, seeded with `ANONYMIZATION_SEED_SECRET + reportId + coords`. It has to be deterministic here specifically because it's recomputed every time instead of stored — otherwise the point would visually jump on every page load. `ANONYMIZATION_SEED_SECRET` only affects this legacy fallback path, not the primary submission-time jitter.

Because displacement is stored once, changing `isSensitiveLocation()` never re-protects rows already saved. `prisma/scripts/backfill_sensitive_locations.ts` does that: it re-runs `processPoint()` on stored rows that are now sensitive but whose public coordinates still equal their real ones. Dry run by default; `--apply` to write; it refuses a non-local `DATABASE_URL` unless `--confirm-host` names that host. Run with `npx tsx --env-file=<file>` against `Report` (`tsx` doesn't read `.env` on its own). **Do not use it to repair a `Test_Report` built by `sync_test_report.cjs`:** that copy sets `Latitude` to `RandomLatitude` on every row, so the check cannot tell protected rows from exposed ones and flags every sensitive row. Fix `Report`, then re-run the sync so the copy picks up the new coordinates. (`--table test_report` remains for a `Test_Report` holding its own submissions.)

### Database

Two parallel Prisma models: `Report` (production) and `Test_Report` (staging). The active table is toggled by `USE_TEST_REPORT_TABLE` — checked as the exact string `"true"`, not just any truthy value — **consistently across the read, write, and admin paths**: `GET /api/points`, `GET /api/luce-area-stats`, `POST /api/submit`, `PATCH /api/reports/[id]`, and `/api/reports/duplicates`. (`GET /api/points` previously keyed off `NODE_ENV`, which could make dev reads and writes disagree about the active table — e.g. a dev submission written to `Report` wouldn't appear on a map reading `Test_Report`. It now uses `USE_TEST_REPORT_TABLE` like everything else.) The `prisma.ts` singleton still switches on `NODE_ENV` for the standard Next.js connection-pool-caching pattern, which is unrelated to table selection.

Key `Report` fields: `Latitude`, `Longitude`, `RandomLatitude`, `RandomLongitude`, `Location` (free text: the place type that drives anonymization), `Activity` (see the vocabulary section below), `NumAbducted`, `Date`, `Sec` (set when the location was sensitive), `RelReportID` (self-referential for grouping related reports), `OnlyStreet`/`StreetGeom`, `CreatedBy`, `Hidden` (see Report visibility). There are no `LocationType`, `ActivityType` or `SubmissionType` columns, despite earlier versions of this file listing them.

Other models in `prisma/schema.prisma`, each backing one route above: `Place_Of_Interest` (`/api/poi`), `Flock_Camera` (`/api/flock`), `Arrest` and `Detainer` (both feed `/api/town-stats`), and `AuditLog` (see above).

`Census_City_Population` / `Census_County_Population` (feeding `/api/census-population`) hold Census Bureau population estimates for the 351 MA municipalities and 14 counties. `City`/`County` are stored **UPPERCASE** to join `towns.json` `TOWN`/`COUNTY` and the map's `filterTown`/`filterCounty` with no normalization; the `Year` column lets a new vintage load alongside 2025. `Census_City_Population` also stores `County` directly — the one place county is not derived from `towns.json` at runtime. Neither staging switch applies: public reference data has no staging copy.

#### `Test_Report` is real data with the coordinates redacted

`Test_Report` is not synthetic. It is refreshed from `Report` by
[`prisma/scripts/sync_test_report.cjs`](prisma/scripts/sync_test_report.cjs),
because local dev reads it when `USE_TEST_REPORT_TABLE=true` and a thin sample
hides clustering behaviour and anything that only appears at real row counts.

```bash
node prisma/scripts/sync_test_report.cjs -DryRun true   # see what would change
node prisma/scripts/sync_test_report.cjs                # replace Test_Report from Report
```

**The invariant: `Test_Report` never holds a real coordinate or a street
address.** On copy, every row's `Latitude`/`Longitude` is overwritten with its
`RandomLatitude`/`RandomLongitude`, and `Address` is set to `null`. `Report` is
read only and keeps both. The script asserts the coordinate half after writing
and fails if it does not hold.

`Address` is dropped rather than copied because nothing reads it from this
table — it exists on `Report` so `POST /api/submit` can geocode a submission
into a point and radius, and `Test_Report` is a disposable copy. Redacting
rather than deleting rows is what lets the table keep its full size: only 2
reports of 530 have been displaced by anonymization (the second, report 40, by
the 2026-10-13 backfill), so dropping the sensitive rows would have cost volume
for no privacy gain.

There is deliberately no opt-out. A flag to keep the real coordinates would
exist only to put them somewhere they are not needed.

Two things to know before editing the script. It copies `id` values across on
purpose: `RelReportID` links related reports by id, and fresh ids would silently
repoint those at unrelated rows and corrupt the Duplicates tab. And it is a
snapshot, so it drifts as new reports arrive and is meant to be re-run.

**The backups are the exception.** The script dumps `Test_Report` to
`/db-export/` before replacing it, and those dumps capture the table *as it was*
— which may predate the redaction. Treat them with the full care the section
below describes, and delete ones you no longer need.

#### Local DB dumps are never committed

`/db-export/` and `/export_csv.ps1` are gitignored and must stay that way. `db-export/Report.csv` is a raw table dump carrying the real `Latitude`/`Longitude` columns — the un-anonymized coordinates this app's whole design exists to keep off the client — and `export_csv.ps1` holds a database credential inline in its `param()` block. Both sat untracked but *unignored* for a while, where a single `git add -A` would have committed them. Regenerate either freely; do not stage it.

#### `Activity` vocabulary: Sighting / Abduction

`Activity` has exactly two valid values, defined once in [`src/constants/incident.ts`](src/constants/incident.ts) as `INCIDENT_TYPES`: **`"Sighting"`** and **`"Abduction"`**. Abductions also carry a `NumAbducted` count of people taken — a different number from the count of abduction incidents, so don't conflate the two.

**The legacy free-form vocabulary is gone from the database.** This section used to say `"Arrest"`, `"Attempted Arrest"`, `"Presence"` and `"Vehicle Sighting"` were still live alongside the new values pending the reload in [`docs/luce-migration.md`](docs/luce-migration.md). Checked directly on 2026-09-13: `Report` is 272 Sighting / 258 Abduction and `Test_Report` is 19 / 15 — no legacy value in either table. Treat the two values above as the whole vocabulary.

**Anything that buckets an `Activity` value must call `activityToIncidentType()`** from `src/constants/incident.ts` rather than comparing strings itself. It still maps the legacy values forward (`Arrest` → Abduction; `Presence`, `Attempted Arrest`, `Vehicle Sighting` → Sighting) and defaults unknown values to Sighting, deliberately: Sighting is the less severe classification, so an unrecognised value can never inflate the abduction count. There is no catch-all "Other" bucket — an unrecognised value landing somewhere vague is how abductions were previously miscounted. Keep that legacy mapping even though nothing in the database needs it today: it costs nothing and it is what makes a re-import of older data safe.

The reason this is centralised: the map's area card (`MapSection.tsx`) and `GET /api/luce-area-stats` compute the same aggregate through separate code paths, and when each had its own copy of the mapping they drifted apart. `OLMap.tsx`'s marker `activityMapping` and cluster-donut counter do the same job for styling and are worth keeping consistent with it.

`BulkUploadComponent` derives the value from LUCE's combined "Incident Description" cell via `parseIncidentDescription()`, which also extracts `NumAbducted`.

### Data sources: LUCE vs DDP vs Census (do not mix)

The app surfaces **three unrelated datasets** that all live in this database:

- **LUCE** — the community-submitted reports (`Report`/`Test_Report`, tagged `CreatedBy` defaulting to `"LUCE"`; the public sighting form stores `"Public"` instead). Everything LUCE submits is verified, so `GET /api/points` turns `CreatedBy === "LUCE"` into a `Verified` boolean that drives the map's "Verified by LUCE" badge — it sends the boolean, never `CreatedBy` itself. Because that badge is a trust claim, `POST /api/submit` decides `CreatedBy` from the session, not the request body: anyone not signed in is stored as `"Public"` whatever `CreatedBy` or `source` they send, since the route is open to anonymous visitors. Public sightings stored before the change still read `"LUCE"`; `prisma/scripts/retag_public_sightings.ts` finds them through their `AuditLog` upload row (`source: "sighting"` or no `actorId`) and re-tags them — dry run by default, `--apply` to write, `--confirm-host` for a non-local database, like the anonymization backfill. It cannot see reports uploaded before the audit log existed and lists those for a person to check rather than guessing. These are the **dots on the map**, served by `/api/points`, and aggregated per area by `/api/luce-area-stats`. LUCE is the primary data the map shows.
- **DDP** — the Deportation Data Project's official arrest/detainer stats (`Arrest`, `Detainer`), served by `/api/town-stats`. DDP appears **only** through the choropleth + the bottom "Town-Level Stats" toggle — that toggle is the *only* DDP surface in the UI.
- **Census** — U.S. Census Bureau population estimates, served by `/api/census-population`. Reference data, never an incident count. Its surfaces are the **Population** tile in the sidebar's DDP view (`MapSidebar.tsx`) and, behind that view's "Show per capita" checkbox, the denominator of the per-100k rates.

Keep them separate: a LUCE view (map dots, county/town filter cards) must show LUCE numbers; DDP numbers appear only via the Town-Level Stats toggle. If a DDP-sourced figure is ever shown inside a LUCE view, label it "(from DDP)". (A past bug had the county/town filter card showing DDP arrest/detainer counts — fixed on `SAJ/fix-filter-card-info`.)

**The separation extends to staging.** Each dataset owns its own switch: `USE_TEST_REPORT_TABLE` for LUCE (`Test_Report`), `USE_TEST_DDP_TABLES` for DDP (`Test_Arrest` / `Test_Detainer`), and Census has none at all. They are independent on purpose — staging a DDP release has nothing to do with which LUCE reports are live, and a single shared flag would mean previewing one dataset silently changed the other. Do not consolidate them.

Census needs the same labelling: the Population tile sits in the DDP view, so it is credited separately in `ddpSourceNote` (built in `MapSection.tsx`, shown in the DDP view's "Sources & notes"), with the year read from the API response.

**Where DDP shows on the map.** There is no floating DDP card any more. While Deportation Statistics is on and an area is focused, the sidebar's area header (`MapSidebar.tsx`, desktop panel and phone sheet alike) gets a **"LUCE reports | DDP stats"** switch. DDP stats uses the same layout as the LUCE numbers — place name, three tiles (Arrests, Detainers, Population) in the DDP yellow — and hides the LUCE report list (tabs, count, chips, cards) so nothing LUCE reads as belonging to the DDP numbers; the Filters button stays. `areaView` lives in `MapSection` so turning DDP on (Map layers on desktop, the filters switch on phones) opens the DDP view.

#### Per-capita rates (`src/lib/perCapita.ts`)

The DDP view's **"Show per capita"** checkbox annotates each count with a per-100k rate against the Census population. Do the arithmetic through `perCapitaRate()` / `formatPerCapitaRate()` rather than inline — the threshold and rounding are judgement calls that a second copy would drift from, the same reason `activityToIncidentType()` is centralised.

**A DDP rate is not a residents-arrested-per-head figure**, for two reasons that must be stated wherever a rate is:

- DDP keys arrests to an apprehension-site landmark (`public/files/site_town_map.json`) and detainers to a facility city, so a town hosting a facility or ICE office absorbs counts for non-residents and reads high against its own population.
- `townStats` is date-filtered, so the numerator is the selected window while the denominator is a population — "per 100k over the dates selected", never an annual rate.

Both are stated in the DDP view whenever the toggle is on, as the first item in its collapsed **"Sources & notes"** toggle (`DdpSourcesToggle` in `MapSidebar.tsx`, above `ddpSourceNote`). It was moved there from the always-visible numbers by request, to keep the area header short; it is still rendered only while rates are shown.

`perCapitaRate()` returns `null` — never `0` or `NaN` — when the population is unknown or under `MIN_POPULATION_FOR_RATE` (1,000). Massachusetts has towns down to ~488 people, where one arrest is 205 per 100k, a figure driven entirely by the denominator; those render as an explained "—". The raw count always stays beside the rate, since a rate shown alone reads as a count.

The **choropleth is still keyed to raw counts** and the toggle does not touch it.

#### Loading Census data

```bash
node prisma/scripts/clean_census_csv.cjs   # data/city_subestimate.csv -> data/census_{city,county}_2025.csv
node prisma/scripts/import_census.cjs      # those CSVs -> Postgres, idempotent
```

The cleaner reads `SUMLEV=061` (all 351 municipalities), **not** `SUMLEV=162` (58 legal cities only, which would leave 293 towns blank), and refuses to write unless names resolve in `towns.json` and per-county sums reconcile. No CSV under `data/` is committed (`/data/*.csv` is ignored) — they are all reproducible. The input is the Census SUB-EST file for MA, [`sub-est2025_25.csv`](https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/cities/totals/sub-est2025_25.csv), saved as `data/city_subestimate.csv`; both scripts name what is missing if you skip a step. Ignore `data/county_subestimate.csv` — despite the name it holds **no county rows**; counties come from `SUMLEV=050` in `city_subestimate.csv`. The scripts sit in `prisma/scripts/` because `.git/info/exclude` has a bare `scripts` pattern that matches at any depth, re-included via `!/prisma/scripts/`.

### Map (`src/components/map/OLMap.tsx`)

~1600-line OpenLayers component. It renders clustered point layers for reports, POIs, and Flock cameras. Sidebar panels (`left-bar/`) show event details, POI info, and camera info. URL query params `?point=id`, `?poi=id`, `?camera=id` open the corresponding sidebar panel on load.

### Report visibility (there is no delete)

Admins do not delete reports — they hide them. `Report.Hidden` / `Test_Report.Hidden` (boolean, default `false`) is flipped by `PATCH /api/reports/[id]` with a JSON body `{ hidden: boolean, reason?: string }`. The row stays in the database; only its visibility moves. (The old `DELETE /api/reports/[id]` handler is gone.)

Hidden means **strictly** hidden — there is no query param, export, or aggregate a visitor can use to observe a hidden report. Every path a client can reach filters on `Hidden: false` **in the database query**, so hidden rows are never serialized at all:

| Path | Behavior |
|---|---|
| `GET /api/points` | `where: { Hidden: false }`. A signed-in admin may pass `?includeHidden=true` — validated with `requireAdmin()`; for anyone else the flag is silently ignored rather than erroring, so an expired session degrades to the public view instead of a broken page. Marked `dynamic = "force-dynamic"` because the response varies by auth. |
| `GET /api/luce-area-stats` | `where: { Hidden: false }`. Hidden reports contribute nothing to the town/county totals — otherwise hiding a report would remove its dot while leaving a `+1` in the count, leaking its existence through the numbers. |
| `GET /api/reports/duplicates` | `where: { Hidden: false }` on every `groupBy`/`findMany`. Hiding a report *is* how an admin resolves a duplicate, so a resolved group collapses instead of reappearing. |
| CSV export on `/data` | `exportableReports` filters `Hidden` out before the data reaches `ExportButton` — the CSV is the one place an admin could accidentally pass a hidden report on. |
| The map (`MapSection.tsx`) | Reads plain `/api/points` with no flag, so hidden reports are invisible there **even to admins**. The map is always exactly the public view. |

`POST /api/submit`'s duplicate checks deliberately *do* match hidden rows: re-submitting a report an admin hid must keep returning 409 rather than quietly creating a fresh visible copy of it.

Where admins see and manage hidden reports: the Reports tab on `/data` only. Signed in, the page fetches `/api/points?includeHidden=true`, greys hidden rows (`.hiddenRow`), tags them with a "Hidden" badge, and renders a `ReportVisibilityToggle` (eye / eye-off) in a `Visibility` column. The Duplicates tab uses the same toggle, and its "Hide the rest, keep selected" button `PATCH`es each non-keeper with an auto-filled reason.

Every flip writes an `AuditLog` row with `action: "hide" | "unhide"`, a pre-change `snapshot`, and the optional free-text `reason` (surfaced as a Reason column in the Logs tab). Flipping a report to the state it is already in is a no-op and writes nothing.

### Report Deduplication

On `POST /api/submit`, the server first checks for an exact match on `(Date, Latitude, Longitude, Location)` (returns 409). It also queries for reports within 0.5 km using Haversine distance and links them via `RelReportID`.

### Authentication

`src/middleware.ts` is just `clerkMiddleware()` with no `auth().protect()` call — it does not itself block or redirect anyone. What it actually does is make Clerk's auth context (`auth()`) available on every route matched by its config (the matcher skips static assets but always runs on `/api`). Actual authorization is enforced ad hoc, per route/page: `requireAdmin()` in the API routes listed in the Admin gate section, and plain `isSignedIn` checks in client components.

On `/report`, signed-out visitors get the sighting form only (submissions stay anonymous via the open `POST /api/submit`); signing in unlocks the verified-arrest and bulk-upload tabs. (History note: the original login feature shipped this way, a June 2025 file restructure accidentally dropped the public sighting form, and it has since been restored.)

## Environment Variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `USE_TEST_REPORT_TABLE` | Exact string `true` → LUCE uses `Test_Report` instead of `Report`. Consulted by **all** report read/write paths: `GET /api/points`, `GET /api/luce-area-stats`, `POST /api/submit`, `PATCH /api/reports/[id]`, `/api/reports/duplicates`. Renamed from `USE_TEST_TABLE`; see below |
| `USE_TEST_DDP_TABLES` | Exact string `true` → `GET /api/town-stats` reads `Test_Arrest` / `Test_Detainer`. Pairs with `python ddp/process_ddp.py --test` (see `ddp/README.md`) |

Both are compared with `=== "true"`, so `=1` or `=yes` does nothing — deliberate, since these gate writes and a loose truthiness check would make a typo a silent table switch. Both are resolved through `usingTestReportTable()` / `usingTestDdpTables()` in [`src/lib/server/tables.ts`](src/lib/server/tables.ts) rather than read inline, so the rename guard below lives in one place.

**`USE_TEST_TABLE` was renamed to `USE_TEST_REPORT_TABLE`.** The old name read as global while it only ever governed `Report`/`Test_Report` — which is how `/api/town-stats` once got wired into it by mistake. Because environment variables live outside this repo (each developer's own `.env*`, plus the host's settings), no code change can update them all, so `usingTestReportTable()` **throws** if the old name is still set and the new one isn't. Without that guard the variable would fall through to `false` and point LUCE reads *and writes* at production `Report` — a staging site would begin writing real submissions into production data, silently. Delete the guard once every environment has been migrated.
| `ANONYMIZATION_SEED_SECRET` | Secret seed for deterministic coordinate jitter — only affects the legacy no-location-type fallback in `GET /api/points`, not the primary submission-time jitter (see Anonymization section) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk public key (inlined into the browser bundle — the `NEXT_PUBLIC_` prefix is what makes that happen) |
| `CLERK_SECRET_KEY` | Clerk secret key (server-only) |
| `GMAPS_API_KEY` | Used by `/api/geocode` (previously mis-documented here as `GOOGLE_MAPS_API_KEY` — that name does not exist in the code) |
| `ACCESS_CODE_MAP` | JSON string mapping bulk-upload access codes to org names, e.g. `{"CODE123":"OrgName"}`. Read by `POST /api/valid-access-code`; without it that route returns a 500. Previously undocumented. |

## CI/CD

Two GitHub Actions workflows:
- **build-check.yml** — runs `lint` + `build` on every push to `main`
- **sync-to-public.yml** — after a successful build, syncs the repo to a public mirror (`ice-tracker-public`) using an orphan branch (strips history)
