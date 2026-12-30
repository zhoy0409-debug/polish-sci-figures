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


def percentages(other_format='General', mixed_column=False):
    book = openpyxl.Workbook()
    sheet = book.active
    sheet.append(['unit', 'before', 'after'])
    for i in range(2, 5):
        sheet.append([str(i), i/10, 10*(i+1)])
        sheet[f'B{i}'].number_format = '0.0%'
        sheet[f'C{i}'].number_format = other_format
    if mixed_column:
        sheet['B4'].number_format = 'General'
        sheet.row_dimensions[4].hidden = True
    buffer = io.BytesIO()
    book.save(buffer)
    return base64.b64encode(buffer.getvalue()).decode()


def followup_workbook():
    book = openpyxl.Workbook()
    initial = book.active
    initial.title = '初诊'
    initial.append(['样本编号', '治疗前', '治疗后'])
    initial.append(['01', 1, 6])
    initial.append(['02', 2, 3])
    second = book.create_sheet('随访')
    second.append(['Study follow-up'])
    second.append([])
    second.append(['受试者', '基线', '第8周'])
    for number in range(4, 13):
        second.append([str(number).zfill(2), number, None if number == 11 else number + 1])
    second.row_dimensions[7].hidden = True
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
    def test_percentage_review_is_explicit_and_does_not_rescale_measurements(self):
        request = dict(data=percentages(), action='inspect')
        result = import_table(request)
        self.assertEqual(result['issue'], 'review')
        self.assertNotIn('rows', result)
        self.assertEqual(result['review']['percent'], dict(cell='B2', stored='0.2', columns=1, sameColumn=False, plainCell='C2'))
        with self.assertRaises(ValueError):
            import_table(dict(request, choices={'percent':'multiply'}))
        accepted = import_table(dict(request, choices={'percent':'stored'}))
        self.assertEqual(accepted['rows'][1:], [['2','0.2','30'], ['3','0.3','40'], ['4','0.4','50']])
        for literal in ('0"%"', r'0\%'):
            result = import_table(dict(request, data=percentages(literal)))
            self.assertEqual(result['review']['percent']['plainCell'], 'C2')
        request['data'] = percentages('0.0%', mixed_column=True)
        mixed = import_table(dict(request, choices={'hidden':'include'}))
        self.assertEqual(mixed['issue'], 'review')
        self.assertTrue(mixed['review']['percent']['sameColumn'])
        self.assertEqual(mixed['review']['percent']['plainCell'], 'B4')
        excluded = import_table(dict(request, choices={'hidden':'exclude'}))
        self.assertIsNone(excluded['review']['percent']['plainCell'])
        self.assertEqual(excluded['rows'][1], ['2','0.2','30'])

    def test_exported_source_blocks_roundtrip(self):
        # Use the Studio writer, then a separate Excel reader and the import
        # engine. Lossless cell text alone cannot prove that COUNT includes it.
        code = r"""
        const fs=require('node:fs'),vm=require('node:vm');
        const D=require('./research-delivery.js');
        const W=vm.runInNewContext(fs.readFileSync('wb-pptx.js','utf8')+'\nStudioWBPptx',{TextEncoder,Blob});
        const data=require('../../../../demo/first-figure/first-figure.json').project.panels[0].table.rows;
        const panel=(id,rows)=>({id,rows,analysis:{},measures:['value']});
        const extra=[data[0],['Control','001','9.40'],['Control','=1+2','10.100'],['Control','C04','9.70'],
          ['Treatment','0003','-0.10'],['Treatment','0004','0.1234567890123456'],['Treatment','T04','1.20e-5']];
        W.archive(D.entries([panel('A',data),panel('B',extra)],'1')).arrayBuffer().then(b=>process.stdout.write(Buffer.from(b).toString('base64')));
        """
        directory = ROOT/'skills/polish-sci-figures/assets/figure-studio'
        data = subprocess.check_output(['node', '-e', code], cwd=directory, text=True)
        book = openpyxl.load_workbook(io.BytesIO(base64.b64decode(data)))
        sheet = book['Fig 1']
        self.assertEqual((sheet['C11'].value, sheet['C11'].number_format), (11, '0.0'))
        self.assertEqual([sheet['C'+str(i)].number_format for i in (29, 30, 31)], ['0.00', '0.000', '0.00'])
        self.assertTrue(all(c.data_type == 'n' for c in sheet['C'][2:26]))
        values = [c.value for c in sheet['C'][2:26]]
        self.assertAlmostEqual((sum(values[12:])-sum(values[:12]))/12, 2.475)
        self.assertEqual(sheet['C33'].value, '0.1234567890123456')
        self.assertEqual(sheet['B30'].data_type, 's')
        self.assertEqual(sheet['B29'].value, '001')
        catalog = import_table(dict(data=data, action='sheets'))
        self.assertEqual([r['range'] for r in catalog['blocks']], ['A2:C26', 'A28:C34'])
        request = dict(data=data, sheet='Fig 1', action='inspect')
        self.assertEqual(import_table(request)['issue'], 'block')
        first = import_table(dict(request, headerRow=2))['rows']
        second = import_table(dict(request, headerRow=28))['rows']
        self.assertEqual(len(first), 25)
        self.assertEqual(first[9][2], '11.0')
        self.assertEqual([x[2] for x in second[1:]], ['9.40','10.100','9.70','-0.10','0.1234567890123456','1.20e-5'])
        # Formula and hidden-row review must be confined to the selected block.
        def inspect(header):
            out = io.BytesIO()
            book.save(out)
            return import_table(dict(request, data=base64.b64encode(out.getvalue()).decode(), headerRow=header))
        sheet['C31'] = '=2+3'
        sheet.row_dimensions[30].hidden = True
        self.assertEqual(inspect(2)['rows'], first)
        self.assertEqual(inspect(28)['issue'], 'formula')
        sheet.insert_rows(10)
        self.assertEqual(inspect(2)['issue'], 'index')
        book['Index']['C2'] = 'A2:C4000'
        self.assertEqual(inspect(2)['issue'], 'index')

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

    def test_worksheet_addresses_beyond_preview_skip_hidden(self):
        request = dict(data=followup_workbook(), action='inspect', sheet='随访', headerRow=3)
        blocked = import_table(request)
        self.assertNotIn('rows', blocked)
        self.assertNotIn('worksheetRows', blocked)
        data = import_table(dict(request, choices={'hidden': 'exclude'}))
        self.assertEqual(data['worksheetRows'], [3, 4, 5, 6, 8, 9, 10, 11, 12])
        self.assertEqual(data['rows'][data['worksheetRows'].index(11)], ['11', '11', ''])
        data = import_table(dict(request, choices={'hidden': 'include'}))
        self.assertEqual(data['worksheetRows'], list(range(3, 13)))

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
        with patch.object(sys, 'path', [str(ROOT/'skills/make-sci-data-figures/scripts'), *sys.path]):
            from table_input import read_rows, WorkbookReview, Worksheet
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'test.xlsx'
            path.write_bytes(base64.b64decode(percentages()))
            with self.assertRaises(WorkbookReview) as review:
                read_rows(path)
            message = str(review.exception)
            self.assertIn('choices.percent', message)
            self.assertNotIn('0.2', message)
            self.assertNotIn('0.2', ' '.join(workbook_warnings(path, 0)))
            rows, source = read_rows(path, Worksheet(0, {'choices':{'percent':'stored'}}))
            self.assertEqual(rows[1], ['2','0.2','30'])
            self.assertEqual(source['choices'], {'percent':'stored'})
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
                           input=json.dumps([workbook(), workbook(True), review_workbook(), review_workbook(False), followup_workbook(), percentages()]),
                           text=True, check=True, timeout=120)
        finally:
            server.shutdown()
            thread.join()


if __name__ == '__main__':
    if sys.argv[1:] == ['--browser']:
        browser_test()
    else:
        unittest.main()
