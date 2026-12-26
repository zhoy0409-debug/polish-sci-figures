"""Regression tests for the versioned Skill → Figure Studio handoff."""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
CLI = ROOT / "sci_figures.py"
SAMPLE = ROOT / "demo/first-figure/first-figure.json"
DATA = ROOT / "docs/media/demo-observations.csv"
BUNDLE = ROOT / "demo/multigroup_workbench"
sys.path[:0] = [str(ROOT / "skills" / name / "scripts") for name in
                ("polish-sci-figures", "make-sci-data-figures")]
from studio_replay import check_external


def invoke(*args):
    return subprocess.run(
        [sys.executable, "-X", "utf8", str(CLI), *map(str, args)], cwd=ROOT,
        text=True, capture_output=True, encoding="utf-8", timeout=120, check=False,
    )


def legacy():
    payload = json.loads(SAMPLE.read_text(encoding="utf-8"))
    table = payload["project"]["panels"][0]["table"]
    table.pop("source", None)
    table.update(name=DATA.name, sha256=hashlib.sha256(DATA.read_bytes()).hexdigest())
    return payload, table


class Handoff(unittest.TestCase):
    def test_official_demo_source_and_analysis(self):
        original = SAMPLE.read_bytes()
        result = invoke("replay", SAMPLE, "--source", DATA, "--json")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        records = json.loads(result.stdout)["results"]
        for code in ["REPLAY_MATCHED", "SOURCE_MATCHED"]:
            self.assertTrue(any(item["code"] == code and item["status"] == "PASS"
                                for item in records), records)
        self.assertEqual(SAMPLE.read_bytes(), original)

    def test_legacy_csv_requires_both_hash_and_cells(self):
        payload, table = legacy()
        checks = check_external(payload, DATA)
        self.assertEqual(len(checks), 1)
        self.assertTrue(checks[0]["legacy"] and checks[0]["file_matches"] and checks[0]["rows_match"])
        self.assertEqual(checks[0]["status"], "matched")
        with tempfile.TemporaryDirectory() as folder:
            replacement = Path(folder) / DATA.name
            raw = DATA.read_bytes()
            replacement.write_bytes(raw.replace(b'"9.4"', b'"9.41"', 1))
            self.assertNotEqual(replacement.read_bytes(), raw)
            self.assertEqual(check_external(payload, replacement)[0]["status"], "changed")
            replacement.write_bytes(raw.replace(b'"Control"', b'Control', 1))
            self.assertEqual(check_external(payload, replacement)[0]["status"], "file_changed")
        table["rows"][1][2] = "9.41"
        self.assertEqual(check_external(payload, DATA)[0]["status"], "changed")
        table.pop("sha256")
        self.assertEqual(check_external(payload, DATA)[0]["status"], "metadata_missing")

    def test_legacy_xlsx_does_not_guess_worksheet(self):
        from openpyxl import Workbook
        payload, table = legacy()
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "measurements.xlsx"
            book = Workbook()
            for row in table["rows"]:
                book.active.append(row)
            book.save(path)
            table.update(name=path.name, sha256=hashlib.sha256(path.read_bytes()).hexdigest())
            check = check_external(payload, path)[0]
            self.assertTrue(check["file_matches"])
            self.assertEqual(check["status"], "metadata_missing")

    def test_numbered_views_and_duplicate_rejection(self):
        with tempfile.TemporaryDirectory() as folder:
            dest = Path(folder) / "views.json"
            result = invoke("studio", BUNDLE, BUNDLE, "--project-out", dest, "--panel-view",
                            "1=raincloud", "--panel-view", "2=box_raw_points")
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            payload = json.loads(dest.read_text(encoding="utf-8"))
            panels, state = payload["project"]["panels"], payload["state"]
            selected = [p["variants"][state["panels"][p["id"]]["variant"]]["name"] for p in panels]
            self.assertEqual(selected, ["raincloud", "box_raw_points"])
            rejected = Path(folder) / "duplicate.json"
            duplicate = invoke("studio", BUNDLE, BUNDLE, "--project-out", rejected, "--panel-view",
                               "1=raincloud", "--panel-view", "1=box_raw_points")
            self.assertNotEqual(duplicate.returncode, 0)
            self.assertIn("more than one requested view", duplicate.stderr)
            self.assertFalse(rejected.exists())

    def test_doctor_reports_node_independently(self):
        result = invoke("doctor", "--font", "DejaVu Sans", "--json")
        reports = json.loads(result.stdout)["results"]
        nodes = [item for item in reports if item["code"] == "NODE_RUNTIME"]
        self.assertEqual(len(nodes), 1)
        self.assertFalse(nodes[0]["blocking"])
        node = shutil.which("node")
        version = subprocess.check_output([node, "--version"], text=True, timeout=10).strip() if node else ""
        ready = version and int(version.lstrip("v").split(".")[0]) >= 18
        self.assertEqual(nodes[0]["status"], "PASS" if ready else "WARN")
        self.assertIn("project-ops", nodes[0]["detail"])


if __name__ == "__main__":
    unittest.main()
