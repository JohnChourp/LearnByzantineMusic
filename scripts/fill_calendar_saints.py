#!/usr/bin/env python3
"""
Fill the saints of the day, the Sunday name, the tone / eothinon and the fast of each day
inside ionic/src/assets/datasets/calendar_celebrations_v1.json, one month per request.

Usage:
  ./scripts/fill_calendar_saints.py 2026-12
  ./scripts/fill_calendar_saints.py 2026-01 2030-12          # inclusive range (years before 2026 are not shipped)
  ./scripts/fill_calendar_saints.py 2026-12 --cache-dir DIR  # keep / reuse the raw month answers

Run it after fill_calendar_month.py: that script resets every non-protected day of its month to
the "no feast" placeholder.

Rules (ClickUp 1amndjnkc88):
- Protected entries (public holidays, seeded feasts) are kept untouched.
- The "no feast" placeholder is replaced by the day's commemoration entry.
- A major feast (marked with a cross) becomes `religious_observance`, every other day `normal_day`.
- The tone of each Sunday must match the tone the app computes; a mismatch stops the run.
- Nothing that names the provider (no source, url or domain) is written to the dataset.
"""

from __future__ import annotations

import argparse
import html
import json
import re
import subprocess
import sys
import time
from datetime import date, timedelta
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import fill_calendar_month as base

MONTH_ENDPOINT = "https://melodos.com/akolouthies/kane_imerologio_akolouthion.php"
REQUEST_PAUSE_SECONDS = 2.0
PLACEHOLDER_TITLE = base.normal_day_entry().title
COMMEMORATION_PRIORITY = base.COMMEMORATION_PRIORITY

FASTING = {
    1: "Κατάλυση εις πάντα.",
    2: "Νηστεία κρέατος· επιτρέπονται γαλακτοκομικά, αυγά και ψάρι.",
    3: "Νηστεία· επιτρέπεται ψάρι.",
    4: "Νηστεία· επιτρέπονται λάδι και θαλασσινά.",
    5: "Αυστηρή νηστεία (αλάδωτα).",
    6: "Αυστηρή νηστεία (αλάδωτα).",
}

# Sunday headings that already name the day: no "Κυριακή" prefix in front of them.
SUNDAY_TITLES_WITHOUT_PREFIX = {"Η", "Ἡ", "ΤΑ", "ΑΓΙΟΝ", "ΠΕΝΤΗΚΟΣΤΗ"}  # "ΤΑ ΑΓΙΑ ΘΕΟΦΑΝΕΙΑ" (6/1/2030)

TONE_NAMES =["Α΄", "Β΄", "Γ΄", "Δ΄", "πλ. Α΄", "πλ. Β΄", "Βαρύς", "πλ. Δ΄"]
SOURCE_TONE_TO_INDEX = {
    "Α": 0, "Β": 1, "Γ": 2, "Δ": 3, "ΠΛΑ": 4, "ΠΛΒ": 5, "ΒΑΡΥΣ": 6, "ΠΛΔ": 7,
}
TONE_SPAN = re.compile(r"Ή?Η?ΧΟΣ\s*([^/<]+?)\s*/\s*ΕΩΘ\s*([^<\s]+)", re.IGNORECASE)


def clean_text(fragment: str) -> str:
    text = re.sub(r"<[^>]+>", " ", fragment)
    text = html.unescape(text).replace(" ", " ")
    text = re.sub(r"\s+", " ", text).strip()
    return text.strip(" ,;·")


def normalize_tone_token(raw: str) -> str:
    token = base.strip_accents(raw).upper()
    return re.sub(r"[^Α-Ω]", "", token)


def app_tone_index(day: date) -> Optional[int]:
    """Port of LiturgicalToneCycle.resolveTone for ordinary weeks (None outside them)."""
    days_from_pascha = (day - base.orthodox_easter_gregorian(day.year)).days
    if -7 <= days_from_pascha <= 6 or 49 <= days_from_pascha <= 55:
        return None
    week_start = day - timedelta(days=(day.isoweekday() % 7))
    cycle_start = base.orthodox_easter_gregorian(day.year) + timedelta(weeks=1)
    if week_start < cycle_start:
        cycle_start = base.orthodox_easter_gregorian(day.year - 1) + timedelta(weeks=1)
    return ((week_start - cycle_start).days // 7) % 8


def parse_row(year: int, month: int, row: list) -> Tuple[str, dict, Optional[int]]:
    """One month row -> (iso day, commemoration entry, tone index or None)."""
    day_number, _weekday, _moon, fasting_code, raw = row
    day = date(year, month, int(day_number))
    tone_index: Optional[int] = None
    eothinon = ""
    tone_match = TONE_SPAN.search(raw)
    if tone_match:
        token = normalize_tone_token(tone_match.group(1))
        if token not in SOURCE_TONE_TO_INDEX:
            raise ValueError(f"{day}: unknown tone token {tone_match.group(1)!r}")
        tone_index = SOURCE_TONE_TO_INDEX[token]
        eothinon = clean_text(tone_match.group(2))
        raw = raw[: tone_match.start()] + raw[tone_match.end():]
        raw = re.sub(r"<span[^>]*>\s*</span>", "", raw)

    # Every Sunday is marked alike: the source puts its cross on most Sundays, not all.
    is_major = "†" in raw or day.isoweekday() == 7
    parts = [clean_text(part).lstrip("† ").strip() for part in re.split(r"<br\s*/?>", raw)]
    parts = [part for part in parts if part]
    if not parts:
        raise ValueError(f"{day}: empty commemoration")
    title = re.sub(r"\.\(", " (", parts[0]).replace("'", "΄")
    if len(title) > 2 and title.endswith(".") and (title[-2] == ")" or title[-2].isupper()):
        title = title[:-1]
    first_word = title.split()[0]
    if (day.isoweekday() == 7 and first_word.upper() == first_word
            and first_word not in SUNDAY_TITLES_WITHOUT_PREFIX):
        title = "Κυριακή " + title
    details = parts[1:]

    description_lines: List[str] = []
    if details:
        description_lines.append("Μνήμη: " + ", ".join(details).rstrip(".") + ".")
    elif not is_major:
        description_lines.append("Μνήμη των αγίων της ημέρας.")
    if tone_index is not None:
        description_lines.append(f"Ήχος {TONE_NAMES[tone_index]} · Εωθινό {eothinon}.")
    fasting = FASTING.get(int(fasting_code))
    if fasting:
        description_lines.append(fasting)

    entry = {
        "title": title,
        "type": "religious_observance" if is_major else "normal_day",
        "is_official_non_working": False,
        "is_half_day": False,
        "description": " ".join(description_lines),
        "priority": COMMEMORATION_PRIORITY,
    }
    return day.isoformat(), entry, tone_index


def fetch_month(year: int, month: int, cache_dir: Optional[Path]) -> list:
    cache_file = cache_dir / f"{year:04d}-{month:02d}.json" if cache_dir else None
    if cache_file and cache_file.exists():
        return json.loads(cache_file.read_text(encoding="utf-8"))
    url = f"{MONTH_ENDPOINT}?etos={year}&minas={month}&palaio=false"
    completed = subprocess.run(
        ["curl", "-sS", "--fail", "-A", "Mozilla/5.0", "-X", "POST", url],
        check=True, capture_output=True, text=True,
    )
    rows = json.loads(completed.stdout)
    if cache_file:
        cache_file.parent.mkdir(parents=True, exist_ok=True)
        cache_file.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
    time.sleep(REQUEST_PAUSE_SECONDS)
    return rows


def merge_day(existing: List[dict], commemoration: dict) -> List[dict]:
    kept = [entry for entry in existing if entry.get("title") != PLACEHOLDER_TITLE
            and entry.get("priority") != COMMEMORATION_PRIORITY]
    return sorted(kept + [commemoration], key=lambda entry: entry["priority"])


def fill_month(dataset: dict, year: int, month: int, rows: list) -> int:
    expected = len(base.month_days(year, month))
    if len(rows) != expected:
        raise ValueError(f"{year}-{month:02d}: expected {expected} rows, got {len(rows)}")
    days = dataset["days"]
    for row in rows:
        day_iso, entry, tone_index = parse_row(year, month, row)
        if tone_index is not None:
            expected_tone = app_tone_index(date.fromisoformat(day_iso))
            if expected_tone is not None and expected_tone != tone_index:
                raise ValueError(
                    f"{day_iso}: tone {TONE_NAMES[tone_index]} differs from the app's "
                    f"{TONE_NAMES[expected_tone]}"
                )
        days[day_iso] = merge_day(days.get(day_iso, []), entry)
    return expected


def assert_no_provider_trace(dataset: dict) -> None:
    serialized = json.dumps(dataset, ensure_ascii=False)
    if re.search(r"https?://|melodos", serialized, re.IGNORECASE):
        raise ValueError("Provider trace found in dataset; nothing written.")


def month_range(start: str, end: str) -> List[Tuple[int, int]]:
    year, month = base.parse_target_arg(start)
    last = base.parse_target_arg(end)
    result = []
    while (year, month) <= last:
        result.append((year, month))
        year, month = (year + 1, 1) if month == 12 else (year, month + 1)
    return result


def main(argv: List[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("start", help="YYYY-MM")
    parser.add_argument("end", nargs="?", help="YYYY-MM, inclusive (default: start)")
    parser.add_argument("--cache-dir", type=Path)
    parser.add_argument("--dry-run", action="store_true", help="parse and check, write nothing")
    args = parser.parse_args(argv)

    dataset = base.load_or_initialize_dataset()
    months = month_range(args.start, args.end or args.start)
    filled = 0
    for year, month in months:
        filled += fill_month(dataset, year, month, fetch_month(year, month, args.cache_dir))
    assert_no_provider_trace(dataset)
    if args.dry_run:
        print(f"dry run: {len(months)} months, {filled} days checked, nothing written")
        return 0
    dataset["days"] = dict(sorted(dataset["days"].items()))
    base.write_dataset(dataset)
    print(f"filled {len(months)} months, {filled} days")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
