"""Cross-entry table fidelity, review gates, and read-only replay."""
from __future__ import annotations

import base64
import csv
import hashlib
import io
import json
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
import threading
import unittest

from openpyxl import Workbook
from test_studio_workbook import review_workbook

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / "skills/make-sci-data-figures/scripts")]
from figure_workbench import read_table
from table_input import WorkbookReview, Worksheet, read_rows
from studio_replay import replay, source_changes, source_key, describe_changes
import sci_figures


def demo():
    return json.loads((ROOT / "demo/first-figure/first-figure.json").read_text(encoding="utf-8"))


def workbook(rename=False):
    book = Workbook()
    book.active.title = "Cover"
    book.active.append(["Not for import"])
    sheet = book.create_sheet("Reviewed")
    sheet.append(["Title"])
    rows = demo()["project"]["panels"][0]["table"]["rows"]
    for row in rows:
        sheet.append(row)
    if rename:
        sheet["B2"] = "New identifier"
    sheet["B3"] = 1
    sheet["B3"].number_format = "000"
    sheet["B4"] = "1"
    sheet["B5"] = "NA"
    sheet["C3"] = 9.72
    sheet.append(["Control", "001", "91"])
    sheet.row_dimensions[sheet.max_row].hidden = True
    buffer = io.BytesIO()
    book.save(buffer)
    return buffer.getvalue()


class TestSources(unittest.TestCase):
    def test_keyed_reorder_with_one_edit_keeps_identifiers_private(self):
        from studio_replay import check_external
        project = demo()
        table = project['project']['panels'][0]['table']
        rows = [list(row) for row in table['rows']]
        rows[1][2] = '19.4'
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/table['source']['name']
            with path.open('w', encoding='utf-8', newline='') as output:
                csv.writer(output).writerows([rows[0], *reversed(rows[1:])])
            result = check_external(project, path)[0]
            self.assertEqual(result['status'], 'changed')
            self.assertTrue(result['reordered'])
            self.assertEqual(result['matched_records'], 24)
            self.assertEqual(result['changed_cell_count'], 1)
            self.assertEqual(result['positions'], [{'record':24, 'source_column':3, 'embedded_record':1}])
            for token in ('C01', '19.4', '9.4'):
                self.assertNotIn(token, json.dumps(result)+describe_changes(result))
            shown = check_external(project, path, show_values=True)[0]
            self.assertEqual(shown['positions'][0]['key'], ['C01'])
            self.assertIn("'9.4' -> '19.4'", describe_changes(shown))

    def test_paired_keys_additions_deletions_and_ambiguous_fallback(self):
        original = [['unit','phase','value'],['01','Pre','1'],['1','Pre','2'],['01','Post','3']]
        new = [original[0], ['01','Post','4'], ['02','Post','6'], original[1]]
        key = source_key({'recipe':{'design':'paired','subject':'unit','group':'phase'}}, original[0])
        self.assertEqual(key, (0,1))
        result = source_changes(original, new, [3,1,0], key_columns=key)
        self.assertEqual(result['key_columns'], [4,2])
        self.assertTrue(result['reordered'])
        self.assertEqual(result['matched_records'], 2)
        self.assertEqual(result['added_records'], [{'record':2}])
        self.assertEqual(result['removed_records'], [{'record':2}])
        self.assertEqual(result['positions'], [{'record':1,'embedded_record':3,'source_column':1}])
        self.assertEqual(source_changes(original, new, key_columns=(0,))['matching'], 'position')
        for invalid in [['','Post','8'],original[1],[' 1','Post','8']]:
            self.assertEqual(source_changes(original, [*new,invalid], key_columns=key)['matching'], 'position')
        self.assertEqual(source_key({}, original[0]), ())
        for view in ("paired_dumbbell", "compare_paired_lines", "compare_paired_change"):
            chart = {"recipe":{"family":"gallery", "parameters":{"view":view}}}
            self.assertEqual(source_key(chart, ["before","unit","after"]), (1,))
            self.assertEqual(source_key(chart, ["unit","unit","before","after"]), ())

    def test_continuous_comparison_rejects_event_codes_on_refresh(self):
        from studio_server import validate_table
        rows = [['unit','group','value'],['01','A','0'],['02','B','1.0'],['03','B','0e0']]
        recipes = [{'design':'independent','subject':'unit','group':'group','value':'value'},
                   {'family':'gallery','parameters':{'view':'compare_mean_ci'}},
                   {'family':'gallery','group_order':['A','B'],'parameters':{'view':'compare_strip_median'}}]
        for recipe in recipes:
            with self.assertRaisesRegex(ValueError,'0/1'):
                validate_table(recipe, rows)
        with self.assertRaisesRegex(ValueError,'0/1'):
            validate_table({'family':'gallery','pair_labels':['A','B']},
                           [['unit','before','after'],['01','1.0','0']])
        self.assertEqual(validate_table({'family':'roc'}, rows), rows[0])

    def test_position_diffs_do_not_infer_sample_matches(self):
        rows = [['unit','value'], ['001','1'], ['002','2'], ['003','3']]
        self.assertEqual(source_changes(rows, [rows[0], *reversed(rows[1:])])["difference"], "row_order")
        self.assertEqual(source_changes(rows, rows[:-1])["difference"], "row_count")
        changed = source_changes(rows, rows[:-1] + [['003','4']], show_values=True)
        self.assertEqual(changed["positions"][0], {"record": 3, "source_column": 2, "field": "value",
                                                   "embedded": "3", "supplied": "4"})
        self.assertIn("'3' -> '4'", describe_changes(changed))
        many = source_changes([['value']]+[['1']]*12, [['value']]+[['2']]*12)
        self.assertEqual(many["changed_cell_count"], 12)
        self.assertEqual(len(many["positions"]), 8)

    def test_legacy_xls_explains_conversion_before_reading_the_file(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "results.XLS"
            for exists in (False, True):
                if exists:
                    path.write_bytes(b"Legacy input must not be parsed as XLSX")
                with self.assertRaisesRegex(ValueError, r"legacy \.xls.*XLSX or CSV"):
                    read_rows(path)
            with self.assertRaisesRegex(ValueError, "does not exist"):
                read_rows(path.with_suffix(".xlsx"))

    def cli(self, *args):
        result = subprocess.run([sys.executable, "-B", str(ROOT/"sci_figures.py"), *map(str,args), "--json"],
                                cwd=ROOT, text=True, encoding="utf-8", capture_output=True, timeout=120)
        self.assertIn(result.returncode, (0, 2), result.stderr)
        return result.returncode, json.loads(result.stdout)

    def test_identity_and_missing_measurements(self):
        rows = [["unit","group","value"], ["NA","N/A","1"], ["001","NULL","NA"],
                ["1","N/A",""], ["NULL","X","1.20"], ["N/A","X","3"]]
        with tempfile.TemporaryDirectory() as directory:
            for suffix in ("csv","tsv","xlsx"):
                path = Path(directory)/("测量."+suffix)
                if suffix == "xlsx":
                    book = Workbook()
                    for row in rows:
                        book.active.append(row)
                    book.save(path)
                else:
                    with path.open("w", encoding="utf-8-sig", newline="") as output:
                        csv.writer(output, delimiter="\t" if suffix=="tsv" else ",").writerows(rows)
                self.assertEqual(read_rows(path)[0], rows)
                for reader in (read_table, sci_figures.read_table):
                    frame = reader(path, text_columns=("unit","group"))
                    self.assertEqual(frame.unit.tolist(), ["NA","001","1","NULL","N/A"])
                    self.assertEqual(frame.group.tolist()[:3], ["N/A","NULL","N/A"])
                    self.assertEqual(frame.value.isna().tolist(), [False,True,True,False,False])
                    self.assertEqual(frame.attrs["data_source"]["sha256"], hashlib.sha256(path.read_bytes()).hexdigest())
                self.assertEqual(sci_figures.read_table(path,preserve_text=True).values.tolist(), rows[1:])

    def test_workbook_gates_and_cli_options(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory)/"table.xlsx"
            options = Path(directory)/"rules.json"
            source.write_bytes(base64.b64decode(review_workbook()))
            with self.assertRaises(WorkbookReview):
                read_table(source)
            rc, report = self.cli("inspect",source)
            self.assertEqual(rc,2)
            self.assertEqual(report["workbook_review"]["issue"],"formula")
            rules = {"choices":{"hidden":"exclude","ids":{"1":"display"},"formulas":"cached"}}
            options.write_text(json.dumps(rules))
            frame = read_table(source, Worksheet(0, rules), text_columns=("unit",))
            self.assertEqual(frame.unit.tolist(),["001","1","NA"])
            self.assertEqual(frame.value.tolist(),[1,77,4])
            rc, report = self.cli("discover", source, "--excel-options", options)
            self.assertEqual(rc,0)
            self.assertEqual(report["source"],frame.attrs["data_source"])
            source.write_bytes(workbook())
            rc, report = self.cli("inspect", source)
            self.assertEqual(rc,2)
            self.assertEqual(report["workbook_review"]["sheets"],["Cover","Reviewed"])
            rules = {"headerRow":2,"choices":{"hidden":"exclude","ids":{"2":"display"}}}
            options.write_text(json.dumps(rules))
            rc, report = self.cli("route", source, "--sheet","Reviewed","--excel-options",options,
                                  "--structure","group-comparison","--design","independent","--group","group",
                                  "--unit","unit","--value","value","--order","Control,Treatment")
            self.assertEqual(rc,0,report)
            self.assertIn("--excel-options",report["argv"])
            self.assertEqual(report["source"]["choices"],rules["choices"])
            self.assertEqual(report["source"]["headerRow"],2)

    def test_supplied_workbook_uses_saved_sheet_header_and_choices(self):
        from studio_replay import check_external
        project = demo()
        table = project["project"]["panels"][0]["table"]
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "source.xlsx"
            path.write_bytes(workbook())
            options = {"headerRow":2, "choices":{"hidden":"exclude", "ids":{"2":"display"}}}
            table["rows"], table["source"] = read_rows(path, Worksheet("Reviewed", options))
            self.assertEqual([row[1] for row in table["rows"][1:4]], ["001", "1", "NA"])
            self.assertEqual(check_external(project, path)[0]["status"], "matched")
            table["source"]["choices"]["hidden"] = "include"
            self.assertEqual(check_external(project, path)[0]["status"], "changed")

    def test_supplied_source_compare_reuses_mapping_without_overwriting(self):
        from studio_replay import check_external, digest
        project = demo()
        table = project["project"]["panels"][0]["table"]
        rows = table["rows"]
        indices = list(reversed(range(len(rows[0]))))
        headers = list(reversed(rows[0])) + ["Unused"]
        def contents(note, value=None):
            body = [headers] + [list(reversed(r)) + [note] for r in rows[1:]]
            if value:
                body[1][0] = value
            return "\n".join("\t".join(r) for r in body)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/"study.tsv"
            data = contents("omitted").encode()
            path.write_bytes(data)
            table["source"] = {"kind":"tsv","name":path.name,"sha256":hashlib.sha256(data).hexdigest(),
                               "rowsSha256":digest(rows),
                               "mapping":{"headers":headers, "indices":indices, "targets":rows[0]}}
            file = Path(folder)/"figure.json"
            file.write_text(json.dumps(project),encoding="utf8")
            original = file.read_bytes()
            status, report = self.cli("replay",file,"--source",path)
            self.assertEqual(status,0,report)
            self.assertEqual(report["sources"][0]["status"],"matched")
            path.write_bytes(contents("updated").encode())
            self.assertEqual(check_external(project,path)[0]["status"],"file_changed")
            path.write_bytes(contents("updated","private-sample-123").encode())
            status, report = self.cli("replay",file,"--source",path)
            self.assertEqual(status,2)
            self.assertEqual(report["sources"][0]["status"],"changed")
            self.assertEqual(report["sources"][0]["positions"], [{"record":1, "source_column":1}])
            self.assertNotIn("private-sample-123",json.dumps(report))
            self.assertEqual(file.read_bytes(),original)
            table["source"]["mapping"]["indices"]=[0]*len(indices)
            self.assertEqual(check_external(project,path)[0]["status"],"blocked")

    def test_replay_does_not_overwrite_or_follow_paths(self):
        from studio_statistics import analyze
        project=demo()
        first=project["project"]["panels"][0]
        state=project["state"]["panels"][first["id"]]
        config={"mode":"raw","group":"group","value":"value","unit":"unit","design":"independent",
                "method":"welch","family":"all_pairs","design_confirmed":True,"unit_role":"independent_experimental_unit"}
        record=analyze(first["recipe"],first["table"]["rows"],config)
        state["statistics"]={**record,"tableKey":first["table"]["sha256"],"binding":"current"}
        first["recipe"]["input"]="missing___file.csv"
        before=json.dumps(project)
        result=replay(project)[0]
        self.assertEqual(result["status"],"matched",result)
        self.assertTrue(result["statistics_replayed"])
        self.assertEqual(json.dumps(project),before)
        state["statistics"]["stale"]=True
        self.assertEqual(replay(project)[0]["status"],"blocked")
        del state["statistics"]["stale"]
        first["analysis"]["group_n"]["Control"]=101
        result=replay(project)[0]
        self.assertEqual(result["status"],"changed",result)
        self.assertIn("group_n.Control",result["changed_fields"])
        first["table"]["source"]={"rowsSha256":"0"*64}
        self.assertEqual(replay(project)[0]["status"],"blocked")
        project["dataDrafts"][first["id"]]=first["table"]["rows"]
        self.assertIn("draft",replay(project)[0]["reason"])


def browser():
    from build_starter import build
    from studio_server import Handler, LoopbackHTTPServer
    with tempfile.TemporaryDirectory() as tmp, LoopbackHTTPServer(("127.0.0.1",0),Handler) as server:
        server.page = build(Path(tmp)/"starter.html")
        server.address = f"127.0.0.1:{server.server_port}"
        server.token = secrets.token_urlsafe(32)
        thread = threading.Thread(target=server.serve_forever,daemon=True)
        thread.start()
        try:
            subprocess.run(["node",str(ROOT/"scripts/test_studio_sources_browser.cjs"),f"http://{server.address}/"],
                           check=True,cwd=ROOT,timeout=300,input=b"\n".join(base64.b64encode(workbook(rename)) for rename in (False, True)))
        finally:
            server.shutdown()
            thread.join(5)


if __name__ == "__main__":
    if "--browser" in sys.argv:
        browser()
    else:
        unittest.main()
