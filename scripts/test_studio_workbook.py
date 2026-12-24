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
                           input=json.dumps([workbook(), workbook(True)]), text=True, check=True, timeout=120)
        finally:
            server.shutdown()
            thread.join()


if __name__ == '__main__':
    if sys.argv[1:] == ['--browser']:
        browser_test()
    else:
        unittest.main()
