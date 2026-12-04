# DDP ingest runbook

How Deportation Data Project figures get into the `Arrest` and `Detainer` tables.

**There is no API and no scheduled job.** This is a manual pipeline that someone
runs by hand when a new DDP release comes out. If the numbers on the map look
stale, it is because nobody has run this recently — not because a sync broke.

DDP is a separate dataset from LUCE and must stay separate. It surfaces in one
place in the UI: the "Town-Level Stats" / Deportation Statistics toggle, its
choropleth, and the per-capita rates on that same card. The dots on the map are
LUCE and never DDP. The Population row on the DDP card is Census data, not
DDP — nothing in this runbook touches it. See "Data sources: LUCE vs DDP vs
Census (do not mix)" in [`CLAUDE.md`](../CLAUDE.md).

---

## Quick reference

The whole update, for someone who has done it before. Every step is expanded
further down; **step 2 is the one that actually needs judgement.**

```bash
# 1. See what's coming. Writes nothing.
python ddp/process_ddp.py --arrests-from-latest --detainers-from-latest --dry-run

# 2. Read the report. Fix any unmapped names (see below), re-run until clean.

# 3. Load into staging.
python ddp/process_ddp.py --arrests-from-latest --detainers-from-latest --test

# 4. Preview: set USE_TEST_DDP_TABLES=true, npm run dev, check the map.

# 5. Ship the exact rows you previewed.
python ddp/process_ddp.py --promote arrests detainers

# 6. Remove USE_TEST_DDP_TABLES=true.
```

**Format:** `--from-latest` downloads DDP's `.parquet` files (~36 MB and ~26 MB),
which need `pyarrow` from `ddp/requirements.txt`. The `.xlsx` versions hold the
same rows but are ~185 MB each and very slow to parse; pass one with
`--arrests <file>` / `--detainers <file>` only if you can't install `pyarrow`.

### What to look for in step 2

| In the report | What it means |
|---|---|
| It **aborted** on a missing column | DDP changed the schema. Fix the constant near the top of the script — `LANDMARK_COLUMNS`, `CITY_COLUMNS` or `STATE_COLUMNS`. It aborts rather than loading garbage |
| `UNKNOWN to the mapping: N rows` | New apprehension sites. **Invisible arrests** until mapped. Full list in `ddp/unmapped_sites.csv`, ranked by row count |
| `matched no MA town` (detainers) | New city spellings for `public/files/city_town_aliases.json` |

Add new sites to [`public/files/site_town_map.json`](../public/files/site_town_map.json)
and new spellings to [`public/files/city_town_aliases.json`](../public/files/city_town_aliases.json).
**Append only** — `site_town_map.json` holds 96 deliberate `null` decisions and
must never be regenerated.

### If it goes wrong

Every write dumps the table it is about to replace to
`ddp/backups/<Table>_<timestamp>.csv`, inside the same transaction and *before*
the `DELETE`. The run prints the psql to restore it, including the `setval` the
id sequence needs. A file parsing to zero rows aborts, an empty staging table
aborts a promote, and each DELETE+INSERT commits together or not at all.

### Expect DDP to change

They renamed `apprehension_site_landmark` to `event_landmark`, and split
`apprehension_city` into `_original` and `_common_case` — **two schema changes in
eleven days** during the work that produced this runbook. Detainers went from
manual-only to automated in the same window. Glance at
<https://github.com/deportationdata/ice/commits/main> before a run.

They have also said a properly processed `apprehension_city` is coming. If it
lands, `city_town_aliases.json` may shrink or disappear, and it reopens the
attribution question that is still undecided (see §4b of `DDP-UPDATE-FIX.md`).

---

## One-time setup

```bash
python -m pip install -r ddp/requirements.txt
```

`DATABASE_URL` must be set. The script looks in your shell environment first,
then `.env.local`, then `.env` — the same order Next.js uses, so it always
resolves to the same database the app would. Every `.env*` name is gitignored
and no template is committed, so which file your checkout uses is whatever you
picked; any of them works.

**The script points at whatever that URL points at**, so check which database
you are aimed at before a live load.

The staging tables need their migration applied once per database:

```bash
npx prisma migrate deploy    # or: npx prisma migrate dev
```

That creates `Test_Arrest` / `Test_Detainer`
(`prisma/migrations/20260907000000_add_ddp_test_tables`). Until it has run,
`--test` will fail with an undefined-table error.

---

## Updating the data

### 1. Get the new release

**No download needed, for either dataset.** DDP publishes its processed datasets
to a public GitHub repo (CC0-1.0) under filenames that never change, so the
script fetches them itself:

```bash
python ddp/process_ddp.py --arrests-from-latest --detainers-from-latest --dry-run
```

There is no API and no API key; these stable URLs are the substitute. To use a
file you downloaded yourself instead, pass `--arrests` / `--detainers` with a
path — every later stage is identical. Both `.parquet` and `.xlsx` are accepted.
For `.xlsx` the script reads the `data` sheet, or failing that the first sheet
that isn't `info`: DDP renamed the arrests sheet to `Arrests (Sheet 1)` in late
2026, and a hard-coded name broke the load.

> **Detainers only became fetchable this way on 2026-09-08**, when DDP published
> it in processed form. Before that it existed only as a raw archive behind a
> one-off `ucla.box.com` URL and had to be downloaded by hand. If you find older
> notes saying detainers is manual-only, they are out of date.

**You do not need to filter the download.** The script applies the Massachusetts
filter itself (`--state`, default `MASSACHUSETTS`), and **refuses to run** if it
cannot find a state column — loading a national file unfiltered would look like
a successful run while putting every state's rows into a Massachusetts map.

The two datasets are filtered on different columns, because they describe
different geography: an arrest has a location (`apprehension_state_filled_in`),
while a detainer is a request lodged with a jail, so its geography is the
facility's (`facility_state`). DDP is not consistent about format across
datasets, so both the full name and the two-letter code are accepted.

If the workbook carries DDP's `info` sheet — Explore-tool exports do — the
script also reads the filter SQL and row count recorded there and warns if they
disagree with what it computes. That sheet is how we finally learned the
original filter was `apprehension_state_filled_in IN ('MASSACHUSETTS')`.

Files dropped in `ddp/` are gitignored, so keeping downloads there is safe.

### 2. Dry run first

```bash
python ddp/process_ddp.py --arrests-from-latest --dry-run
```

Runs every stage except the write: filters, reports site and town coverage, and
prints how many rows would land. It does not touch the database. Read the
coverage report before continuing.

### 3. Resolve any unknown sites

Arrests reach a town through [`public/files/site_town_map.json`](../public/files/site_town_map.json).
`GET /api/town-stats` **silently drops** any apprehension site that doesn't
resolve — so an unmapped site is invisible arrests, not an error message.

The dry run splits these into two groups:

- **intentionally unmapped** — already in `site_town_map.json` with
  `"mapped_town": null`. These are out-of-state or non-specific sites
  ("ALTERNATIVES TO DETENTION", "ATLANTA, GA"). Decided, not missing. Ignore them.
- **UNKNOWN to the mapping** — site names this release introduced. These need a
  decision, and the full list is written to `ddp/unmapped_sites.csv` sorted by
  how many arrests each one accounts for.

For each unknown site, add an entry to `site_town_map.json`:

```json
{ "site_name": "NEW DISTRICT COURT", "mapped_town": "SOMERVILLE", "confidence": 1.0 }
```

Use `"mapped_town": null` when the site genuinely has no Massachusetts town.
Recording the null is what stops it being re-reported as unknown next time.
`mapped_town` must match a `TOWN` value in
[`public/files/towns.json`](../public/files/towns.json), uppercased.

**Append only.** This file accumulates across releases and is never regenerated —
see "Where `site_town_map.json` comes from" below before editing it.

Detainers do **not** use this file — they map on `facility_city` directly, so
what drops them is a city matching no MA town. Those go to
`ddp/unmatched_facility_cities.csv`. Out-of-state facilities there are expected;
an MA town with a typo is a real bug worth fixing at the mapping layer.

Re-run the dry run until the unknown count is zero (or everything left is
deliberate).

### 4. Load into staging first

```bash
python ddp/process_ddp.py --arrests-from-latest --test
```

`--test` writes to `Test_Arrest` / `Test_Detainer` instead of the live tables.
The script prints a banner naming its target before it writes anything, so you
can always see which set you are about to touch.

Staging is selected by an **explicit flag, not by an environment variable**. A
script that silently picked its target from the environment is how you wipe
production believing you are writing to staging; a flag is visible in the
command you typed and in your shell history.

### 5. Preview, then go live

Run a dev server with **`USE_TEST_DDP_TABLES=true`** and `GET /api/town-stats`
reads the staging tables, so the map shows the new release exactly as visitors
would see it.

> **This is DDP's own switch, not the LUCE one.** `USE_TEST_REPORT_TABLE` controls
> `Report` / `Test_Report` and affects the map dots, the area cards and the
> submit path — it has nothing to do with DDP, and you should leave it alone
> while previewing a DDP release. Setting the wrong one means either your
> preview silently shows live DDP figures, or the map's LUCE data changes
> underneath you for no reason. Census has no staging switch at all.

While previewing, the things to check are the choropleth shading and the
Town-Level Stats toggle. When it looks right, **promote** — this copies the
staged rows straight across, server-side:

```bash
python ddp/process_ddp.py --promote arrests
```

Promote is why staging is worth doing. Without it, going live would mean a
second full run, and with `--arrests-from-latest` that is a second *download* —
DDP could publish in between, so you would have verified one release and
shipped a different one. Promoting ships the exact rows you looked at.

It refuses if the staging table is empty, dumps the live table first like any
other load, and leaves staging untouched so the same release can be re-promoted.
Pass both datasets if you staged both: `--promote arrests detainers`.

To skip staging and load straight to the live tables, run step 4 without
`--test`. It is the same pipeline; you just don't get to look first.

Either way this is **wipe-and-reload**, not an upsert: the destination table is
emptied and rebuilt, from the file when loading or from the staging table when
promoting. Three things protect you:

- **Every write dumps the table it is about to replace** to
  `ddp/backups/<Table>_<timestamp>.csv`, inside the same transaction and before
  the `DELETE`. If the dump fails, the whole transaction rolls back and nothing
  is destroyed. The script prints the exact psql commands to restore it.
  `--no-backup` skips this; there is rarely a good reason to.
- **The DELETE and INSERT commit together or not at all**, so a failure
  part-way leaves the old data intact.
- **Nothing empty ever replaces something full**: a file parsing to zero usable
  rows aborts a load, and an empty staging table aborts a promote. A bad path or
  a renamed column cannot quietly empty a table.

`--arrests` and `--detainers` are independent — pass just one to reload only
that table, and likewise for `--promote`.

### 6. Confirm it landed

Load the map, switch on the Deportation Statistics toggle, and check the
attribution line at the bottom of the DDP card. It reads "Data available from
*month* to *month*", computed live from the rows that actually made it through
town mapping, so it's a quick confirmation the new release landed.

---

## Where `site_town_map.json` comes from

**Nothing in this repo generates it**, and that is checked rather than assumed.
Two searches over the full history of every branch — for the string
(`git log --all -S "site_town_map"`, and the same for `mapped_town`) and for
every commit that touched the file (`git log --all -- public/files/site_town_map.json`)
— turn up no tooling. The only two commits that have ever written it,
`498af54 add hard coded stats of arrests + detainers` and `9ff2e53 update ddp
data to april batch`, add it as a finished blob alongside CSVs and route
changes. No generator was ever committed, and no `.py` / `.cjs` / `.ipynb` has
ever been deleted from history either, so it isn't a script that existed and was
removed.

What the file's own contents tell you:

- **It was not produced by string matching.** All 543 entries carry one of eight
  round confidence values — 411 at `1.0`, 97 at `0.0`, twelve each at `0.9` and
  `0.8`, seven at `0.95`, and four below that. A fuzzy matcher would emit
  continuous scores like `0.857`. An entry such as `"ATTELBORO POLICE DEPT" ->
  ATTLEBORO` at `0.95` is typo correction, which is judgement — an LLM or a
  person, not an algorithm.
- **It is cumulative, not regenerated.** All 226 sites in the most recent release
  are present, plus 317 entries that are not in it. The April batch was appended
  to March's rather than rebuilt.
- **`confidence` is decorative.** `/api/town-stats` reads only `mapped_town`
  (`if (entry.mapped_town)`), so a `0.5` guess is weighted exactly like a `1.0`
  exact match. Treat the score as a note to the next reviewer, not as something
  the app enforces.

**So treat the file as append-only.** Regenerating it wholesale would discard 317
accumulated decisions, including the 96 deliberate `null`s that are the only
reason known-irrelevant sites stop being re-reported as unknown every release.

### One known bad entry

```json
{ "site_name": "HAR GENERAL AREA, NON-SPECIFIC", "mapped_town": "HARTFORD", "confidence": 0.0 }
```

It is the single entry where an explicit `0.0` confidence still carries a town,
and Hartford is in Connecticut. Because `confidence` is ignored, these arrests
are attributed to a town name that matches nothing in `towns.json`, so they are
dropped anyway — just for the wrong reason and without appearing in either
coverage report. It should be `"mapped_town": null`. Left as-is here because
changing it is a data fix, not a tooling one.

### Reconstructing the mapping step

Until this is scripted, the workflow that matches how the file has actually been
maintained:

1. Run the dry run (step 2) to get `ddp/unmapped_sites.csv` — new site names only.
2. Give that list, plus the 351 `TOWN` values from `public/files/towns.json`, to
   an LLM and ask for `{site_name, mapped_town, confidence}` objects, with an
   explicit `null` for anything that has no Massachusetts town.
3. Review by hand anything below `0.9`. Historically that is 17 entries out of
   543, so the review is small.
4. **Append** the results. Do not rewrite entries that are already there.

## Notes and known rough edges

- **No provenance record.** Nothing in the database says which DDP release is
  loaded. The date range on the card is the only hint.
- **`arrests_march.csv` and `detain_march.csv`** are still written into
  `public/files/` but nothing in the app reads them — leftovers from before this
  data moved into Postgres. Same for the tracked `arrests.csv` / `detain.csv`.
  The `_march` in the names is stale too.
- **The mapping step is not scripted.** `process_ddp.py` emits the site list
  (`ddp/ddp_apprehension_sites.csv`) but nothing in this repo turns it into
  `site_town_map.json`, and nothing ever did — see "Where `site_town_map.json`
  comes from" above. Step 3 is a hand edit.
- **Don't automate this on a schedule yet.** A cron job would load new site names
  straight into the silent-drop path in step 3. Script the mapping first.

## Files

| Path | Committed? | What it is |
|---|---|---|
| `ddp/process_ddp.py` | yes | The ingest script |
| `ddp/requirements.txt` | yes | Its Python dependencies |
| `public/files/site_town_map.json` | yes | Apprehension site → MA town. **Edit this in step 3** |
| `public/files/city_town_aliases.json` | yes | `apprehension_city` → MA town: villages, Boston neighbourhoods, misspellings |
| `public/files/towns.json` | yes | MA town boundaries; source of valid town names |
| `ddp/backups/` | no | **Pre-wipe dumps.** One CSV per table per load. Your rollback |
| `ddp/*.parquet`, `ddp/*.xlsx` | no | Raw DDP releases, downloaded by `--from-latest` or by hand |
| `ddp/unmapped_sites.csv` | no | Generated: sites needing a mapping decision |
| `ddp/unmatched_cities.csv` | no | Generated: city values matching no MA town |
| `ddp/unmatched_facility_cities.csv` | no | Generated: detainer cities matching no MA town |
| `ddp/ddp_apprehension_sites.csv` | no | Generated: every site name in the release |
| `ddp/ddp_facility_cities.csv` | no | Generated: every facility city in the release |

Backups are never pruned automatically — they are small, and deleting someone's
only rollback to save a few kilobytes is a bad trade. Clear out old ones by hand
when you're confident a load is good.
