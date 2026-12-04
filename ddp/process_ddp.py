"""
Ingest a Deportation Data Project (DDP) release into the Arrest / Detainer tables.

The pipeline runs in stages: fetch -> filter -> attribute -> report -> load.
Only the FETCH stage differs between running this by hand and running it on a
schedule, so automating this later means scheduling step 1, not rewriting it.

Usage:
    # 1a. fetch by hand: point at a file you downloaded yourself
    python process_ddp.py --arrests arrests-latest.parquet

    # 1b. fetch automatically: pull DDP's stable "-latest" files from GitHub
    python process_ddp.py --arrests-from-latest --detainers-from-latest

    # inspect everything without touching the database
    python process_ddp.py --arrests-from-latest --dry-run

    # stage, look at it on a dev server, then ship exactly those rows
    python process_ddp.py --arrests-from-latest --test
    python process_ddp.py --promote arrests

At least one arrests or detainers source is required; each loads independently.
Both datasets are now fetchable from stable URLs - detainers only since DDP
published it in processed form on 2026-09-08, before which it had to be
downloaded by hand.

The MA filter is applied HERE, in code, so it no longer matters whether whoever
downloaded the file remembered to filter it. If the workbook carries DDP's `info`
sheet, its recorded Filter SQL and row count are checked against what we compute.

Each upload is a single transaction: the DELETE and the INSERT commit together,
or neither lands. Rows that do not resolve to a Massachusetts town are reported
before anything is written, because GET /api/town-stats silently drops them.
"""

import argparse
import csv
import json
import os
import re
import sys
import time
import urllib.request
from pathlib import Path

import pandas as pd
import psycopg
from dotenv import load_dotenv


SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parent
PUBLIC_FILES = REPO_ROOT / "public" / "files"
SITE_TOWN_MAP = PUBLIC_FILES / "site_town_map.json"
TOWNS_GEOJSON = PUBLIC_FILES / "towns.json"
CITY_ALIASES = PUBLIC_FILES / "city_town_aliases.json"

# DDP publishes its processed datasets to a public GitHub repo (CC0-1.0) under
# filenames that never change - "-latest" IS the version. This is the automation
# hook: there is no API, but these URLs are stable and need no key.
_RAW = "https://github.com/deportationdata/ice/raw/refs/heads/main/data"
DDP_LATEST = {
    "arrests": f"{_RAW}/arrests-latest.parquet",
    # Detainers was published in processed form on 2026-09-08 ("Processed
    # detainers data", #11). Before that it existed only as a raw archive behind
    # a non-stable ucla.box.com URL and had to be fetched by hand.
    "detainers": f"{_RAW}/detainers-latest.parquet",
    "joined": f"{_RAW}/joined-arrests-detention-stays-latest.parquet",
}
# Parquet, not .xlsx: the same data at roughly a sixth of the size (arrests:
# 36 MB against 185 MB), and pandas reads it in seconds. The arrests workbook's
# one sheet is ~1.6 GB of XML once unzipped, which openpyxl takes a very long
# time to get through. .xlsx is still accepted via --arrests / --detainers.

# Each dataset records geography differently: an arrest has a location, a
# detainer is a request lodged with a jail, so its geography is the facility's.
# First column present wins.
STATE_COLUMNS = {
    "arrests": ["apprehension_state_filled_in", "apprehension_state_original"],
    "detainers": ["facility_state"],
}
DEFAULT_STATE = "MASSACHUSETTS"
# DDP is not consistent about state format across datasets - arrests spell
# MASSACHUSETTS out, facility columns elsewhere in their data use two-letter
# codes - so accept either rather than guessing. A wrong guess would not be
# silent anyway: a filter matching nothing aborts and prints the values present.
STATE_ALIASES = {"MASSACHUSETTS": {"MA"}}

# Staging tables, mirroring the Report / Test_Report convention. Selected by an
# explicit --test flag rather than by USE_TEST_DDP_TABLES: the app reads that var
# because the whole environment must agree, but an operator script that silently
# picked its target from the environment is how you wipe production believing you
# are writing to staging. A flag is visible in shell history and cannot be wrong
# by accident.
TEST_TABLES = {"Arrest": "Test_Arrest", "Detainer": "Test_Detainer"}
BACKUP_DIR = SCRIPT_DIR / "backups"

# Destination columns, in insert order. `id` is deliberately excluded: promoting
# copies rows between tables and lets the live sequence assign fresh ids rather
# than carrying the staging table's over.
DB_COLUMNS = {
    "Arrest": ["ApprehensionDate", "ApprehensionTime", "BirthYear",
               "Gender", "CitizenshipCountry", "ApprehensionSiteLandmark"],
    "Detainer": ["Date", "BirthYear", "Gender",
                 "CitizenshipCountry", "DetentionFacility", "FacilityCity"],
}
DATASET_TABLES = {"arrests": "Arrest", "detainers": "Detainer"}

# Highest precedence first, matching Next.js. See get_db_connection().
ENV_FILES = (".env.local", ".env")

# ICE renamed this field. Newer releases (and DDP's processed files) call it
# event_landmark; older exports called it apprehension_site_landmark. Accept
# either so one script reads both.
LANDMARK_COLUMNS = ["event_landmark", "apprehension_site_landmark"]

# The city field moved too. The September 2026 processed arrests file splits the
# hand-typed value into apprehension_city_original and a case-normalised
# apprehension_city_common_case; earlier files carried a single apprehension_city.
# DDP's most-processed version is preferred first so we inherit any future
# cleaning they do - they have said a properly processed city field is coming,
# and "common_case" is currently only casing, not semantic correction.
CITY_COLUMNS = [
    "apprehension_city_common_case",
    "apprehension_city_original",
    "apprehension_city",
]

# DDP works out which rows are repeat episodes of the same event and ships the
# verdict in this column rather than removing the rows, so consumers can see
# what was excluded. Applies to both datasets.
DEDUP_COLUMN = "duplicate_drop_row"

ARREST_COLUMNS = [
    "apprehension_date",
    "apprehension_date_time",
    "birth_year",
    "gender",
    "citizenship_country",
]
DETAINER_COLUMNS = [
    "detainer_prepare_date",
    "birth_year",
    "gender",
    "citizenship_country",
    "detention_facility",
    "facility_city",
]

# apprehension_city is unusable before this year. In 2022 and 2023, 94% and 82%
# of attributable rows read "BURLINGTON" - the ICE field office - which is an
# administrative placeholder, not where anyone was arrested. From 2024 it falls
# to 23%, and from 2025 to 11%. See DDP-UPDATE-FIX.md for the measurements.
CITY_FIELD_RELIABLE_FROM = 2024


# ------------------------------------------------------------ 1. fetch ---

def download(url, dest_dir):
    """Fetch a DDP -latest file. The only stage that differs under automation."""
    dest = dest_dir / url.rsplit("/", 1)[-1]
    print(f"Downloading {url}")
    print(f"  -> {dest}")
    with urllib.request.urlopen(url) as r, open(dest, "wb") as f:
        total = int(r.headers.get("Content-Length") or 0)
        read = 0
        while chunk := r.read(1 << 20):
            f.write(chunk)
            read += len(chunk)
            if total:
                print(f"\r  {read/1e6:.1f} / {total/1e6:.1f} MB", end="", flush=True)
    print(f"\n  done ({dest.stat().st_size/1e6:.1f} MB)")
    return dest


# ------------------------------------------------------------- 2. load ---

def read_info_sheet(path):
    """DDP's Explore exports carry an `info` sheet recording the filter that
    produced them. Absent on bulk downloads, which is fine - we filter ourselves."""
    try:
        info = pd.read_excel(path, sheet_name="info")
    except Exception:
        return None
    if not {"field", "value"} <= set(info.columns):
        return None
    return {str(r["field"]).strip(): str(r["value"]).strip() for _, r in info.iterrows()}


def data_sheet_name(path):
    """The sheet holding the rows. DDP has called it "data" and, from late 2026,
    "Arrests (Sheet 1)" - so take "data" if present, else the first sheet that
    isn't the `info` metadata sheet, rather than hard-coding either name."""
    sheets = pd.ExcelFile(path).sheet_names
    if "data" in sheets:
        return "data"
    candidates = [s for s in sheets if s != "info"]
    if not candidates:
        raise SystemExit(f"ERROR: {path.name} has no data sheet (sheets: {sheets})")
    if len(candidates) > 1:
        print(f"  note: several sheets {candidates}; reading {candidates[0]!r}")
    return candidates[0]


def load_dataset(path, required_columns, label):
    """Read the dataset, failing early if DDP renamed a column we depend on."""
    path = Path(path)
    print(f"Reading {label} from {path.name} ...")
    if path.suffix == ".parquet":
        try:
            df = pd.read_parquet(path)
        except ImportError:
            raise SystemExit(
                "ERROR: reading .parquet needs pyarrow.  pip install pyarrow\n"
                "       Or use the .xlsx version of the same file."
            )
    else:
        df = pd.read_excel(path, sheet_name=data_sheet_name(path))
    print(f"  read {len(df)} rows, {len(df.columns)} columns")

    missing = [c for c in required_columns if c not in df.columns]
    if missing:
        raise SystemExit(
            f"ERROR: {path.name} is missing expected column(s): {', '.join(missing)}\n"
            f"       Columns present: {', '.join(map(str, df.columns))}\n"
            "       ICE changes field names between releases. Update the column\n"
            "       list and the row builder before re-running."
        )
    return df


def resolve_landmark_column(df):
    for c in LANDMARK_COLUMNS:
        if c in df.columns:
            return c
    raise SystemExit(
        f"ERROR: no landmark column found. Looked for: {', '.join(LANDMARK_COLUMNS)}\n"
        f"       Columns present: {', '.join(map(str, df.columns))}"
    )


# ----------------------------------------------------------- 3. filter ---

def filter_to_state(df, state, info, dataset):
    """Apply the state filter ourselves rather than trusting the download.

    If the file came from DDP's Explore tool it already carries the filter in its
    `info` sheet; we check that it agrees rather than assuming it does.
    """
    candidates = STATE_COLUMNS[dataset]
    column = next((c for c in candidates if c in df.columns), None)
    if column is None:
        # Refuse rather than fall through to "use everything". A national file
        # loaded unfiltered would look like a successful run while quietly
        # putting every state's rows into a Massachusetts map.
        raise SystemExit(
            f"ERROR: no state column found in this {dataset} file.\n"
            f"       Looked for: {', '.join(candidates)}\n"
            f"       Columns present: {', '.join(map(str, df.columns))}\n"
            "       Refusing to load unfiltered - that would put every state's\n"
            "       rows into a Massachusetts-only map."
        )

    wanted = {state.upper()} | STATE_ALIASES.get(state.upper(), set())
    before = len(df)
    out = df[df[column].astype(str).str.strip().str.upper().isin(wanted)]
    print(f"\n--- State filter ---")
    print(f"  {column} in {sorted(wanted)}: {len(out)} of {before} rows")
    if out.empty:
        raise SystemExit(
            f"ERROR: no rows matched {column} in {sorted(wanted)}.\n"
            f"       Values present: {sorted(df[column].dropna().astype(str).unique())[:10]}"
        )

    if info:
        sql = info.get("Filter SQL", "")
        claimed = info.get("Rows (filtered)", "").replace(",", "")
        if sql:
            states = re.findall(r"'([A-Z ]+)'", sql.upper())
            if states and state.upper() not in states:
                print(f"  WARNING: the file's own Filter SQL names {states}, not {state}.")
                print(f"           Recorded SQL: {sql}")
        if claimed.isdigit() and int(claimed) != before:
            print(f"  WARNING: info sheet says {claimed} rows, workbook has {before}.")
        else:
            print(f"  info sheet agrees: {info.get('Dataset','?')}, "
                  f"generated {info.get('Generated at','?')}")
    return out


def drop_flagged_duplicates(df, dataset):
    """Honour DDP's duplicate verdict instead of loading rows it excluded.

    ICE's exports repeat the same event across episodes. Loading the flagged
    rows anyway inflates every count by about 1%, and would make our totals
    quietly disagree with DDP's own published figures.

    That the flag is meant to be applied is not a guess: on the September 2026
    release, 17,445 Massachusetts arrests minus the 210 flagged rows is exactly
    the 17,235 in DDP's joined arrests-and-stays file, which ships with them
    already removed.
    """
    print("\n--- Duplicates ---")
    if DEDUP_COLUMN not in df.columns:
        print(f"  no {DEDUP_COLUMN} column in this {dataset} file - nothing to drop")
        return df
    flagged = df[DEDUP_COLUMN].fillna(False).astype(bool)
    if flagged.any():
        print(f"  dropped {int(flagged.sum())} rows DDP flagged {DEDUP_COLUMN} "
              f"({100 * flagged.mean():.1f}%), {int((~flagged).sum())} remain")
    else:
        print(f"  no rows flagged {DEDUP_COLUMN}")
    return df[~flagged]


# -------------------------------------------------------- 4. attribute ---

def load_site_town_map():
    """Return (site -> town for resolved sites, every site name the map knows).

    The two differ on purpose: site_town_map.json carries deliberate
    "mapped_town": null entries for out-of-state and non-specific sites. Those
    are decided, not missing, so they are reported apart from unknown names.
    """
    entries = json.loads(SITE_TOWN_MAP.read_text(encoding="utf-8"))
    resolved = {e["site_name"].upper(): e["mapped_town"].upper()
                for e in entries if e.get("mapped_town")}
    known = {e["site_name"].upper() for e in entries}
    return resolved, known


def load_town_names():
    towns = json.loads(TOWNS_GEOJSON.read_text(encoding="utf-8"))
    return {f["properties"]["TOWN"].upper() for f in towns["features"]}


def load_city_aliases():
    doc = json.loads(CITY_ALIASES.read_text(encoding="utf-8"))
    return {k.upper(): v.upper() for k, v in doc["aliases"].items()}


def normalize_city(value, towns, aliases):
    """DDP's apprehension_city is hand-typed. Strip the state suffix, fold
    villages/neighbourhoods/misspellings, then require a real town name."""
    if pd.isna(value):
        return None
    c = re.sub(r",\s*(MA|MASSACHUSETTS)\.?$", "", str(value).strip().upper())
    c = c.strip(" ,.")
    c = aliases.get(c, c)
    return c if c in towns else None


def report_attribution(df, landmark_col):
    """Compare the two ways of placing an arrest in a town, without changing
    what gets loaded. Switching attribution is a pending team decision; this
    report is the evidence for it."""
    towns = load_town_names()
    resolved, known = load_site_town_map()
    aliases = load_city_aliases()

    lm = df[landmark_col].map(
        lambda v: resolved.get(str(v).strip().upper()) if pd.notna(v) else None)
    city_col = next((c for c in CITY_COLUMNS if c in df.columns), None)
    city = (df[city_col].map(lambda v: normalize_city(v, towns, aliases))
            if city_col else pd.Series([None] * len(df), index=df.index))

    print("\n--- Town attribution ---")
    print(f"  via {landmark_col} -> site_town_map.json : "
          f"{lm.notna().sum():>6} of {len(df)} rows ({100*lm.notna().sum()/len(df):.1f}%), "
          f"{lm.nunique()} towns")
    if not city_col:
        print(f"  no city column present (looked for {', '.join(CITY_COLUMNS)})")
        return
    label = f"  via {city_col} -> towns.json"
    print(f"{label:<42}: {city.notna().sum():>6} of {len(df)} rows "
          f"({100 * city.notna().sum() / len(df):.1f}%), {city.nunique()} towns")

    years = pd.to_datetime(df["apprehension_date"], errors="coerce").dt.year
    recent = years >= CITY_FIELD_RELIABLE_FROM
    if recent.any():
        cr = city[recent]
        top = cr.value_counts()
        share = 100 * top.iloc[0] / max(len(cr.dropna()), 1) if len(top) else 0
        print(f"\n  Restricted to {CITY_FIELD_RELIABLE_FROM}+ ({recent.sum()} rows), where DDP's city field is usable:")
        print(f"    attributed: {cr.notna().sum()} ({100*cr.notna().sum()/max(recent.sum(),1):.1f}%), "
              f"{cr.nunique()} towns")
        print(f"    largest town: {top.index[0] if len(top) else '-'} "
              f"({top.iloc[0] if len(top) else 0} rows, {share:.1f}%)")
    older = ~recent
    if older.any():
        co = city[older]
        top = co.value_counts()
        if len(top):
            share = 100 * top.iloc[0] / max(len(co.dropna()), 1)
            print(f"\n    Before {CITY_FIELD_RELIABLE_FROM} ({older.sum()} rows) the city field is an")
            print(f"    administrative placeholder: {top.index[0]} alone is {share:.1f}% of it.")
            print("    Do not attribute those years by city.")

    unmatched = df.loc[city.isna() & df[city_col].notna(), city_col]
    if len(unmatched):
        vc = (unmatched.astype(str).str.strip().str.upper()
              .str.replace(r",\s*(MA|MASSACHUSETTS)\.?$", "", regex=True).value_counts())
        out = SCRIPT_DIR / "unmatched_cities.csv"
        vc.rename_axis("City").reset_index(name="Number").to_csv(out, index=False)
        print(f"\n  {len(unmatched)} rows have a city that is not an MA town "
              f"({len(vc)} distinct). Top 10:")
        for v, n in vc.head(10).items():
            print(f"    {n:>5}  {v}")
        print(f"  Full list: {out.relative_to(REPO_ROOT)} - add real ones to "
              f"{CITY_ALIASES.relative_to(REPO_ROOT)}")


def report_arrest_site_coverage(df, landmark_col):
    """Report which apprehension sites GET /api/town-stats will drop, and why."""
    resolved, known = load_site_town_map()
    grouped = (df[landmark_col].dropna().astype(str).str.strip().str.upper()
               .value_counts())

    unknown, deliberate = [], []
    for site, count in grouped.items():
        if site in resolved:
            continue
        (deliberate if site in known else unknown).append((site, int(count)))
    unknown.sort(key=lambda x: -x[1])

    deliberate_rows = sum(c for _, c in deliberate)
    unknown_rows = sum(c for _, c in unknown)
    total = int(grouped.sum())

    print("\n--- Arrest site -> town coverage ---")
    print(f"  {total} rows carry a landmark, across {len(grouped)} distinct sites")
    print(f"  mapped to a town:       {total - deliberate_rows - unknown_rows} rows")
    print(f"  intentionally unmapped: {deliberate_rows} rows "
          f"({len(deliberate)} sites already marked mapped_town: null)")
    print(f"  UNKNOWN to the mapping: {unknown_rows} rows ({len(unknown)} sites)")

    if not unknown:
        print("  No new site names in this release. Nothing to map.")
        return []
    out_path = SCRIPT_DIR / "unmapped_sites.csv"
    pd.DataFrame(unknown, columns=["Site", "Number"]).to_csv(out_path, index=False)
    print(f"\n  These {unknown_rows} rows will NOT appear on the map until each site")
    print(f"  is added to {SITE_TOWN_MAP.relative_to(REPO_ROOT)} - either a town,")
    print("  or an explicit null if it genuinely has no MA town.")
    print(f"  Full list written to {out_path.relative_to(REPO_ROOT)}. Top 15:")
    for site, count in unknown[:15]:
        print(f"    {count:>6}  {site}")
    if len(unknown) > 15:
        print(f"    ... and {len(unknown) - 15} more")
    return unknown


def report_detainer_city_coverage(df):
    """Detainers skip site_town_map.json and use facility_city directly, so what
    silently drops them is a city matching no MA town.

    Applies city_town_aliases.json exactly as GET /api/town-stats does. The two
    must agree: a report that counts a row as lost while the app resolves it is
    worse than no report, because it sends someone hunting a problem that isn't
    there.
    """
    towns = load_town_names()
    aliases = load_city_aliases()
    grouped = (df["facility_city"].dropna().astype(str).str.strip().str.upper()
               .value_counts())

    direct = aliased = 0
    unmatched = []
    for city, count in grouped.items():
        town = aliases.get(city, city)
        if town not in towns:
            unmatched.append((city, int(count)))
        elif town != city:
            aliased += int(count)
        else:
            direct += int(count)

    unmatched_rows = sum(n for _, n in unmatched)
    total = int(grouped.sum())

    print("\n--- Detainer facility city -> town coverage ---")
    print(f"  {total} rows across {len(grouped)} distinct cities")
    print(f"  matched an MA town directly: {direct} rows")
    print(f"  matched via an alias:        {aliased} rows "
          f"(neighbourhoods, villages, misspellings)")
    print(f"  matched no MA town:          {unmatched_rows} rows "
          f"({len(unmatched)} cities)")
    if unmatched:
        out_path = SCRIPT_DIR / "unmatched_facility_cities.csv"
        pd.DataFrame(unmatched, columns=["Site", "Number"]).to_csv(out_path, index=False)
        print("  (Out-of-state facilities are expected here. Anything that looks")
        print(f"   like an MA town belongs in {CITY_ALIASES.relative_to(REPO_ROOT)}.)")
        print(f"  Full list written to {out_path.relative_to(REPO_ROOT)}. Top 10:")
        for city, count in unmatched[:10]:
            print(f"    {count:>6}  {city}")
    return unmatched


# ------------------------------------------------------------- 5. load ---

def get_db_connection():
    """Resolve DATABASE_URL the way the Next.js app does.

    Next.js reads .env.local ahead of .env, with real shell variables beating
    both, and every .env* name is gitignored with no committed template - so
    which file a given checkout uses is whatever that developer happened to
    pick. Reading only one of them meant the script worked for some teammates
    and not others.

    It matters beyond convenience: if the script and the app resolved
    DATABASE_URL from different files they could point at different databases,
    and you would load a release into one while previewing it against another,
    with nothing to indicate why the numbers looked stale. load_dotenv never
    overwrites an already-set variable, so loading highest-precedence-first
    reproduces Next.js's order exactly.
    """
    for candidate in ENV_FILES:
        load_dotenv(REPO_ROOT / candidate)
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise SystemExit(
            "ERROR: DATABASE_URL is not set. Looked in the environment and in "
            f"{', '.join(ENV_FILES)} under {REPO_ROOT}."
        )
    return psycopg.connect(url)


def lock_table(cur, table):
    """Stop anything writing to a table while we read and replace it.

    Without this, a row committed between the backup SELECT and the DELETE is
    destroyed without ever reaching the backup: at READ COMMITTED the DELETE
    sees a newer snapshot than the SELECT did. The DDP tables take no live
    writes today, so this is precaution rather than an observed loss - but the
    same shape of bug was real in prisma/scripts/sync_test_report.cjs, where
    /api/submit writes continuously.

    SHARE ROW EXCLUSIVE blocks INSERT/UPDATE/DELETE and still permits SELECT, so
    the site keeps serving reads while a load runs. The lock is released when the
    transaction ends.
    """
    cur.execute(f'LOCK TABLE "{table}" IN SHARE ROW EXCLUSIVE MODE')


def backup_table(cur, table):
    """Dump a table's current contents to a timestamped CSV before it is wiped.

    Runs on the same cursor, inside the same transaction, immediately before the
    DELETE. If writing the file fails, the exception propagates and the whole
    transaction rolls back, so we can never destroy rows we failed to save.

    This is the real protection against a bad release: it needs nobody to
    remember anything, unlike a staging table that only helps if someone looks.
    """
    cur.execute(f'SELECT * FROM "{table}" ORDER BY id')
    cols = [d.name for d in cur.description]
    rows = cur.fetchall()
    if not rows:
        print(f'  "{table}" is currently empty - nothing to back up')
        return None

    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    path = BACKUP_DIR / f"{table}_{time.strftime('%Y%m%d_%H%M%S')}.csv"
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(cols)
        w.writerows(rows)
    print(f"  backed up {len(rows)} existing rows -> {path.relative_to(REPO_ROOT)}")
    return path


def replace_table(table, columns, rows, backup=True):
    """Wipe and reload one table inside a single transaction.

    The backup, the DELETE and the INSERT all commit together or not at all:
    psycopg's connection context manager commits on a clean exit and rolls back
    on any exception, so a failure part-way through cannot leave the table empty
    or half-loaded.
    """
    if not rows:
        raise SystemExit(
            f'ERROR: refusing to run - 0 usable rows for "{table}". '
            "Wiping the table for an empty load is almost certainly not intended."
        )
    placeholders = ", ".join(["%s"] * len(columns))
    quoted = ", ".join(f'"{c}"' for c in columns)
    insert_sql = f'INSERT INTO "{table}" ({quoted}) VALUES ({placeholders})'

    print(f'\nUploading {len(rows)} rows to "{table}" ...')
    start = time.time()
    saved = None
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            lock_table(cur, table)
            if backup:
                saved = backup_table(cur, table)
            else:
                print("  --no-backup: skipping the pre-wipe dump")
            cur.execute(f'DELETE FROM "{table}"')
            deleted = cur.rowcount
            cur.executemany(insert_sql, rows)
    print(f'  replaced {deleted} rows with {len(rows)} in "{table}" '
          f"in {time.time() - start:.1f}s")
    if saved:
        print(f"\n  To undo this load, in psql:")
        print(f'    TRUNCATE "{table}";')
        print(f"    \\copy \"{table}\" FROM '{saved}' CSV HEADER")
        print(f"    SELECT setval(pg_get_serial_sequence('\"{table}\"', 'id'), "
              f'COALESCE((SELECT MAX(id) FROM "{table}"), 1));')
        print("  (the dump includes the id column, so the sequence needs resetting)")


def promote_tables(bases, backup=True):
    """Copy staging tables over their live counterparts, server-side.

    This closes the gap that made staging only half-useful: without it, going
    live meant a second run of the whole pipeline, so with --arrests-from-latest
    the staged file and the shipped file were two separate downloads and DDP
    could publish between them. You would have verified one release and shipped
    another. Promoting copies the exact rows you previewed.

    Everything happens inside one transaction, per table: the live table is
    dumped, emptied, and refilled by an INSERT ... SELECT that never leaves the
    server. Rows are copied by column name, excluding id, so the live sequence
    stays consistent.
    """
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            for base in bases:
                test = TEST_TABLES[base]
                cols = ", ".join(f'"{c}"' for c in DB_COLUMNS[base])

                # Lock the destination before its backup is read, and the
                # source before its rows are counted, so the count, the backup
                # and the copy all describe the same state.
                lock_table(cur, base)
                lock_table(cur, test)

                cur.execute(f'SELECT COUNT(*) FROM "{test}"')
                staged = cur.fetchone()[0]
                if staged == 0:
                    raise SystemExit(
                        f'ERROR: "{test}" is empty - nothing to promote to "{base}".\n'
                        f"       Load it first:  python {Path(__file__).name} "
                        f"--arrests <file> --test"
                    )

                print(f'\nPromoting "{test}" -> "{base}" ({staged} staged rows) ...')
                start = time.time()
                saved = backup_table(cur, base) if backup else None
                if not backup:
                    print("  --no-backup: skipping the pre-wipe dump")

                cur.execute(f'DELETE FROM "{base}"')
                deleted = cur.rowcount
                cur.execute(f'INSERT INTO "{base}" ({cols}) SELECT {cols} FROM "{test}"')
                print(f'  replaced {deleted} rows with {cur.rowcount} in "{base}" '
                      f"in {time.time() - start:.1f}s")
                if saved:
                    print(f"  rollback available at {saved.relative_to(REPO_ROOT)}")

    print("\nPromoted. The staging tables are left as they are, so the same "
          "release can be re-promoted without reloading.")


def _date(v):
    return None if pd.isna(v) else str(pd.to_datetime(v).date())


def build_arrest_rows(df, landmark_col):
    rows, skipped = [], 0
    for _, row in df.iterrows():
        d = _date(row.get("apprehension_date"))
        if d is None:
            skipped += 1
            continue
        t = row.get("apprehension_date_time")
        rows.append((
            d,
            None if pd.isna(t) else str(pd.to_datetime(t).time()),
            int(row["birth_year"]) if pd.notna(row.get("birth_year")) else 0,
            str(row["gender"]) if pd.notna(row.get("gender")) else "Unknown",
            str(row["citizenship_country"]) if pd.notna(row.get("citizenship_country")) else "Unknown",
            str(row[landmark_col]) if pd.notna(row.get(landmark_col)) else "Unknown",
        ))
    if skipped:
        print(f"  skipped {skipped} arrest rows with no apprehension_date")
    return rows


def build_detainer_rows(df):
    rows, skipped = [], 0
    for _, row in df.iterrows():
        d = _date(row.get("detainer_prepare_date"))
        if d is None:
            skipped += 1
            continue
        rows.append((
            d,
            int(row["birth_year"]) if pd.notna(row.get("birth_year")) else 0,
            str(row["gender"]) if pd.notna(row.get("gender")) else "Unknown",
            str(row["citizenship_country"]) if pd.notna(row.get("citizenship_country")) else "Unknown",
            str(row["detention_facility"]) if pd.notna(row.get("detention_facility")) else "Unknown",
            str(row["facility_city"]) if pd.notna(row.get("facility_city")) else "Unknown",
        ))
    if skipped:
        print(f"  skipped {skipped} detainer rows with no detainer_prepare_date")
    return rows


# -------------------------------------------------------------- main ---

def parse_args():
    p = argparse.ArgumentParser(
        description="Load a DDP release into the Arrest / Detainer tables.")
    p.add_argument("--arrests", metavar="FILE",
                   help="Local DDP arrests file (.xlsx or .parquet)")
    p.add_argument("--arrests-from-latest", action="store_true",
                   help="Download DDP's arrests-latest.parquet from GitHub instead")
    p.add_argument("--detainers", metavar="FILE",
                   help="Local DDP detainers file (.xlsx or .parquet)")
    p.add_argument("--detainers-from-latest", action="store_true",
                   help="Download DDP's detainers-latest.parquet from GitHub instead")
    p.add_argument("--state", default=DEFAULT_STATE,
                   help=f"State to filter to (default: {DEFAULT_STATE})")
    p.add_argument("--test", action="store_true",
                   help="Write to Test_Arrest / Test_Detainer instead of the live "
                        "tables. Pair with USE_TEST_DDP_TABLES=true on a dev server to "
                        "preview the result on the map before going live")
    p.add_argument("--promote", nargs="+", choices=sorted(DATASET_TABLES),
                   metavar="DATASET",
                   help="Copy the named staging tables over their live "
                        "counterparts (arrests, detainers). Ships the exact rows "
                        "you previewed, with no second download")
    p.add_argument("--no-backup", action="store_true",
                   help="Skip the pre-wipe CSV dump of the table being replaced")
    p.add_argument("--dry-run", action="store_true",
                   help="Parse, filter and report, but do not touch the database")
    a = p.parse_args()

    if a.promote:
        if (a.arrests or a.arrests_from_latest
                or a.detainers or a.detainers_from_latest):
            p.error("--promote is a separate operation; run it on its own once "
                    "the staged data looks right")
        if a.test:
            p.error("--promote writes to the live tables by definition; "
                    "--test makes no sense with it")
        return a

    if not (a.arrests or a.arrests_from_latest
            or a.detainers or a.detainers_from_latest):
        p.error("supply one of --arrests / --arrests-from-latest / --detainers "
                "/ --detainers-from-latest / --promote")
    if a.arrests and a.arrests_from_latest:
        p.error("--arrests and --arrests-from-latest are mutually exclusive")
    if a.detainers and a.detainers_from_latest:
        p.error("--detainers and --detainers-from-latest are mutually exclusive")
    for path in (a.arrests, a.detainers):
        if path and not Path(path).is_file():
            p.error(f"file not found: {path}")
    return a


def target_table(base, use_test):
    return TEST_TABLES[base] if use_test else base


def main():
    args = parse_args()

    if args.promote:
        bases = [DATASET_TABLES[d] for d in args.promote]
        print("=" * 68)
        print("  Promoting STAGING -> LIVE: "
              + ", ".join(f"{TEST_TABLES[b]} -> {b}" for b in bases))
        print("=" * 68)
        if args.dry_run:
            print("\n[dry run] no tables were changed")
            return
        promote_tables(bases, backup=not args.no_backup)
        return

    if args.dry_run:
        print("DRY RUN - the database will not be modified.\n")
    else:
        which = "STAGING" if args.test else "LIVE"
        tables = ", ".join(target_table(t, args.test) for t in TEST_TABLES)
        print("=" * 68)
        print(f"  Writing to {which} tables: {tables}")
        if not args.test:
            print("  (pass --test to write to the staging tables instead)")
        print("=" * 68)

    if args.arrests or args.arrests_from_latest:
        src = (download(DDP_LATEST["arrests"], SCRIPT_DIR)
               if args.arrests_from_latest else Path(args.arrests))
        info = read_info_sheet(src)
        df = load_dataset(src, ARREST_COLUMNS, "arrests")
        landmark_col = resolve_landmark_column(df)
        print(f"  landmark column: {landmark_col}")
        df = filter_to_state(df, args.state, info, "arrests")
        df = drop_flagged_duplicates(df, "arrests")
        report_arrest_site_coverage(df, landmark_col)
        report_attribution(df, landmark_col)
        rows = build_arrest_rows(df, landmark_col)
        table = target_table("Arrest", args.test)
        if args.dry_run:
            print(f'\n[dry run] would replace "{table}" with {len(rows)} rows')
        else:
            replace_table(table, DB_COLUMNS["Arrest"], rows,
                          backup=not args.no_backup)

    if args.detainers or args.detainers_from_latest:
        print()
        src = (download(DDP_LATEST["detainers"], SCRIPT_DIR)
               if args.detainers_from_latest else Path(args.detainers))
        info = read_info_sheet(src)
        df = load_dataset(src, DETAINER_COLUMNS, "detainers")
        df = filter_to_state(df, args.state, info, "detainers")
        df = drop_flagged_duplicates(df, "detainers")
        report_detainer_city_coverage(df)
        rows = build_detainer_rows(df)
        table = target_table("Detainer", args.test)
        if args.dry_run:
            print(f'\n[dry run] would replace "{table}" with {len(rows)} rows')
        else:
            replace_table(table, DB_COLUMNS["Detainer"], rows,
                          backup=not args.no_backup)

    print("\nDone.")


if __name__ == "__main__":
    sys.exit(main())
