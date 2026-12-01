import importlib.util
import sys
import unittest
from datetime import date
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SCRIPTS))


def load(name):
    spec = importlib.util.spec_from_file_location(name, SCRIPTS / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


load("fill_calendar_month")
SAINTS = load("fill_calendar_saints")

SUNDAY_ROW = [
    6, "Κυριακή", 27, 3,
    '<strong>† Ι΄ ΛΟΥΚΑ (Συγκύπτ.) <span class="ar">ΉΧΟΣ Β΄/ΕΩΘ Ε΄</span> </strong><br>Νικολάου ἀρχ. Μύρων',
]
WEEKDAY_ROW = [1, "Τρίτη", 22, 3, "Ναούμ Προφήτου, Φιλαρέτου τοῦ ἐλεήμονος"]


class FillCalendarSaintsTest(unittest.TestCase):
    def test_sunday_row_keeps_name_saints_tone_and_fast(self):
        day, entry, tone = SAINTS.parse_row(2026, 12, SUNDAY_ROW)
        self.assertEqual("2026-12-06", day)
        self.assertEqual(1, tone)
        self.assertEqual("religious_observance", entry["type"])
        self.assertEqual("Κυριακή Ι΄ ΛΟΥΚΑ (Συγκύπτ.)", entry["title"])
        self.assertIn("Μνήμη: Νικολάου ἀρχ. Μύρων.", entry["description"])
        self.assertIn("Ήχος Β΄ · Εωθινό Ε΄.", entry["description"])
        self.assertIn("επιτρέπεται ψάρι", entry["description"])

    def test_sunday_without_cross_is_still_marked(self):
        row = [29, "Κυριακή", 0, 3, '<span class="ar">ΉΧΟΣ Α΄/ΕΩΘ Δ΄</span>ΙΓ΄ ΛΟΥΚΑ.(Πλούσ. νεανίου)']
        _, entry, _ = SAINTS.parse_row(2026, 11, row)
        self.assertEqual("religious_observance", entry["type"])
        self.assertEqual("Κυριακή ΙΓ΄ ΛΟΥΚΑ (Πλούσ. νεανίου)", entry["title"])

    def test_ordinary_day_is_normal_day_without_marker(self):
        _, entry, tone = SAINTS.parse_row(2026, 12, WEEKDAY_ROW)
        self.assertIsNone(tone)
        self.assertEqual("normal_day", entry["type"])
        self.assertEqual("Ναούμ Προφήτου, Φιλαρέτου τοῦ ἐλεήμονος", entry["title"])

    def test_merge_keeps_protected_entries_and_drops_placeholder(self):
        _, entry, _ = SAINTS.parse_row(2026, 12, WEEKDAY_ROW)
        holiday = {"title": "Χριστούγεννα", "type": "public_holiday", "priority": 10}
        placeholder = {"title": SAINTS.PLACEHOLDER_TITLE, "type": "normal_day", "priority": 1000}
        merged = SAINTS.merge_day([holiday, placeholder], entry)
        self.assertEqual([holiday, entry], merged)
        # Running twice does not duplicate the commemoration.
        self.assertEqual([holiday, entry], SAINTS.merge_day(merged, entry))

    def test_app_tone_port_matches_known_sundays(self):
        # 2026-12-06 is Β΄ (index 1); Thomas Sunday 2026-04-19 starts the cycle at Α΄.
        self.assertEqual(1, SAINTS.app_tone_index(date(2026, 12, 6)))
        self.assertEqual(0, SAINTS.app_tone_index(date(2026, 4, 19)))
        self.assertIsNone(SAINTS.app_tone_index(date(2026, 4, 12)))  # Pascha, Bright Week

    def test_tone_mismatch_stops_the_month(self):
        wrong = list(SUNDAY_ROW)
        wrong[4] = wrong[4].replace("ΉΧΟΣ Β΄", "ΉΧΟΣ Γ΄")
        dataset = {"days": {}}
        rows = [[i + 1, "x", 0, 1, "Άγιος"] for i in range(31)]
        rows[5] = wrong
        with self.assertRaises(ValueError):
            SAINTS.fill_month(dataset, 2026, 12, rows)

    def test_feast_on_sunday_gets_no_sunday_prefix(self):
        row = [6, "Κυριακή", 0, 1, '<strong>† ΤΑ ΑΓΙΑ ΘΕΟΦΑΝΕΙΑ <span class="ar">ΉΧΟΣ Δ΄/ΕΩΘ Α΄</span></strong>']
        _, entry, _ = SAINTS.parse_row(2030, 1, row)
        self.assertEqual("ΤΑ ΑΓΙΑ ΘΕΟΦΑΝΕΙΑ", entry["title"])

    def test_wrong_number_of_rows_stops_the_month(self):
        rows = [[i + 1, "x", 0, 1, "Άγιος"] for i in range(30)]
        dataset = {"days": {}}
        with self.assertRaises(ValueError):
            SAINTS.fill_month(dataset, 2026, 12, rows)
        self.assertEqual({}, dataset["days"])

    def test_provider_trace_stops_the_write(self):
        clean = {"days": {"2026-12-01": [{"title": "Ναούμ", "description": "Μνήμη."}]}}
        SAINTS.assert_no_provider_trace(clean)
        for trace in ("https://example.com", "δες melodos.com", "MELODOS"):
            dataset = {"days": {"2026-12-01": [{"title": "Ναούμ", "description": trace}]}}
            with self.assertRaises(ValueError):
                SAINTS.assert_no_provider_trace(dataset)


if __name__ == "__main__":
    unittest.main()
