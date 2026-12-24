"""Test worksheet selection. Pass --browser for real Chrome + local engine."""
import base64
import io
import json
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT/'skills/polish-sci-figures/scripts'), str(ROOT/'desktop')]
from studio_discovery import import_table


def workbook(single=False):
    book = openpyxl.Workbook()
    if single:
        sheet = book.active
    else:
        book.active.title = 'Instructions'
        book.active.append(['Choose the data sheet'])
        sheet = book.create_sheet('实验数据')
        sheet.append(['Title'])
    sheet.append(['unit', 'group', 'value'])
    for i, code in enumerate(['001', '1', 'NA', '002', '2', '003']):
        sheet.append([code, 'A' if i < 3 else 'B', i+1])
    buffer = io.BytesIO()
    book.save(buffer)
    return base64.b64encode(buffer.getvalue()).decode()


def review_workbook(missing=True):
    from openpyxl.worksheet import _writer
    from openpyxl.xml.functions import Element, SubElement
    book = openpyxl.Workbook()
    sheet = book.active
    sheet.append(['unit', 'group', 'value'])
    sheet.append([1, 'A', 1])
    sheet['A2'].number_format = '000'
    sheet.append(['001', 'A', '=1+2' if missing else 2])
    sheet.row_dimensions[3].hidden = True
    sheet.append(['1', 'B', '=2+3'])
    sheet.append(['NA', 'B', 4])
    sheet['C5'].number_format = '0.00'
    original = _writer.write_cell

    def write_cell(stream, worksheet, cell, styled):
        if cell.coordinate != 'C4':
            return original(stream, worksheet, cell, styled)
        # openpyxl cannot save caches. Deliberately supply a stale result so
        # a test detects any attempt to recalculate or discard this formula.
        element = Element('c', r='C4')
        SubElement(element, 'f').text = '2+3'
        SubElement(element, 'v').text = '77'
        stream.write(element)

    buffer = io.BytesIO()
    with patch.object(_writer, 'write_cell', write_cell):
        book.save(buffer)
    return base64.b64encode(buffer.getvalue()).decode()


class SheetTests(unittest.TestCase):
    def test_list_with_non_tabular_first_sheet(self):
        data = workbook()
        self.assertEqual(import_table(dict(data=data, action='sheets')), {'sheets':['Instructions','实验数据']})
        with self.assertRaises(ValueError):
            import_table(dict(data=data))
        self.assertEqual(import_table(dict(data=data, action='inspect', sheet=0))['issue'], 'empty')
        bad = import_table(dict(data=data, action='inspect', sheet=1))
        self.assertEqual(bad['issue'], 'header')
        self.assertNotIn('rows', bad)
        self.assertEqual(bad['preview'][1], ['unit','group','value'])
        good = import_table(dict(data=data, action='inspect', sheet='实验数据', headerRow=2))
        self.assertEqual([r[0] for r in good['rows']], ['unit','001','1','NA','002','2','003'])
        self.assertEqual(good['rows'], import_table(dict(data=workbook(True)))['rows'])

    def test_invalid_selection_does_not_fall_back(self):
        data = workbook()
        for bad in [dict(action='other'), dict(sheet='missing'), dict(sheet=-1), dict(sheet=True),
                    dict(headerRow=0), dict(headerRow=True), dict(headerRow=1.5), dict(headerRow=10002)]:
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                import_table(dict(data=data, **bad))

    def test_no_rows_until_hidden_ids_and_cached_formulas_are_resolved(self):
        data = review_workbook()
        blocked = import_table(dict(data=data, action='inspect'))
        self.assertNotIn('rows', blocked)
        self.assertEqual(blocked['issue'], 'formula')
        self.assertEqual(blocked['review']['missing']['examples'], ['C3'])
        self.assertEqual(blocked['review']['cached']['examples'], ['C4'])
        self.assertEqual(blocked['review']['hidden']['examples'], [3])
        self.assertNotIn('2+3', json.dumps(blocked))
        opts = {'hidden':'exclude','ids':{'1':'display'},'formulas':'cached'}
        for choice in opts:
            pending = {k:v for k,v in opts.items() if k != choice}
            self.assertNotIn('rows', import_table(dict(data=data, action='inspect', choices=pending)))
        ready = import_table(dict(data=data, choices=opts))
        self.assertEqual(ready['previewRows'], [1, 2, 4, 5])
        self.assertEqual([r[0] for r in ready['rows']], ['unit','001','1','NA'])
        self.assertEqual(ready['rows'][2][-1], '77')
        padded, = ready['review']['padded']
        self.assertEqual((padded['rawDuplicates'], padded['displayDuplicates']), (1, 0))
        self.assertNotIn('ambiguous', ready['review'])
        with self.assertRaises(ValueError):
            import_table(dict(data=data, choices={**opts, 'hidden':'include'}))

    def test_raw_values_include_hidden_and_reject_unknown_choices(self):
        data = review_workbook(missing=False)
        opts = {'hidden':'include','ids':{'1':'raw'},'formulas':'cached'}
        result = import_table(dict(data=data, choices=opts))
        self.assertEqual([r[0] for r in result['rows']], ['unit','1','001','1','NA'])
        self.assertEqual(result['review']['padded'][0]['displayDuplicates'], 1)
        for bad in [dict(hidden=True), dict(ids={'0':'raw'}), dict(ids={'1':'guess'}), dict(formulas='evaluate')]:
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                import_table(dict(data=data, action='inspect', choices=bad))

    def test_cli_review_is_sheet_specific_and_excludes_raw_data(self):
        from studio_discovery import workbook_warnings
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'test.xlsx'
            path.write_bytes(base64.b64decode(review_workbook()))
            risks = ' '.join(workbook_warnings(path, 0))
            for expected in ('hidden rows','zero padding','Missing formula','stale','C3','C4'):
                self.assertIn(expected, risks)
            for private in ('001','2+3','77'):
                self.assertNotIn(private, risks)
            path.write_bytes(base64.b64decode(workbook()))
            self.assertEqual(workbook_warnings(path, '实验数据'), [])


def browser_test():
    from build_starter import build
    from studio_server import Handler, LoopbackHTTPServer
    with tempfile.TemporaryDirectory() as directory, LoopbackHTTPServer(('127.0.0.1', 0), Handler) as server:
        server.page = build(Path(directory)/'starter.html')
        server.address = f'127.0.0.1:{server.server_port}'
        server.token = secrets.token_urlsafe(32)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            subprocess.run(['node', str(ROOT/'scripts/test_studio_workbook_browser.cjs'),
                            f'http://{server.address}/', server.page.as_uri()],
                           input=json.dumps([workbook(), workbook(True), review_workbook(), review_workbook(False)]),
                           text=True, check=True, timeout=120)
        finally:
            server.shutdown()
            thread.join()


if __name__ == '__main__':
    if sys.argv[1:] == ['--browser']:
        browser_test()
    else:
        unittest.main()
