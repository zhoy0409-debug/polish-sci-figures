"""Synthetic PDF fixtures exercise the real PDFium decoder, image matcher and CLI."""
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import numpy as np
from pypdf import PdfWriter
from pypdf.generic import (ArrayObject, DecodedStreamObject, DictionaryObject,
                           NameObject as N, NumberObject as I)

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'skills/polish-sci-figures/scripts'))
from pdf_duplicates import check_pdf


def _pdf():
    doc = PdfWriter()

    def stream(data, attrs):
        value = DecodedStreamObject()
        value.set_data(data)
        value.update({N('/'+key): item for key, item in attrs.items()})
        return doc._add_object(value)

    def raster(size, seed):
        data = np.random.default_rng(seed).integers(0, 256, (size, size, 3), dtype='uint8')
        return stream(data.tobytes(), dict(Type=N('/XObject'), Subtype=N('/Image'), Width=I(size),
                                           Height=I(size), ColorSpace=N('/DeviceRGB'), BitsPerComponent=I(8)))

    img, other, icon = raster(96, 10), raster(96, 20), raster(16, 30)
    res = DictionaryObject({N('/XObject'): DictionaryObject({N('/Picture'): img})})
    form = stream(b'q 80 0 0 60 5 10 cm /Picture Do Q',
                  dict(Type=N('/XObject'), Subtype=N('/Form'), BBox=ArrayObject(map(I, [0, 0, 120, 120])), Resources=res))

    def page(draws, rotation=0):
        item = doc.add_blank_page(width=400, height=300)
        if rotation:
            item.rotate(rotation)
        item[N('/Resources')] = DictionaryObject({N('/XObject'): DictionaryObject({
            N('/Picture'): img, N('/Other'): other, N('/Icon'): icon, N('/Nested'): form})})
        item[N('/Contents')] = stream(draws, {})

    page(b'q 100 0 0 70 25 100 cm /Picture Do Q q 90 0 0 90 150 10 cm /Picture Do Q '
         b'q 70 0 0 70 315 10 cm /Icon Do Q')
    page(b'q 100 0 0 80 60 100 cm /Other Do Q q 8 0 0 8 30 50 cm /Picture Do Q')
    page(b'q 1 0 0 1 40 15 cm /Nested Do Q', rotation=90)
    page(b'q 0 0 0 rg 20 20 60 60 re f Q')
    buf = io.BytesIO()
    doc.write(buf)
    return buf.getvalue()


class CrossPage(unittest.TestCase):
    def test_cli(self):
        with tempfile.TemporaryDirectory() as d:
            src, out = Path(d)/'screen & inspect.pdf', Path(d)/'new-report'
            data = _pdf()
            src.write_bytes(data)
            cmd = [sys.executable, str(ROOT/'sci_figures.py'), 'check-pdf-images', str(src), '--out', str(out), '--json']
            run = subprocess.run(cmd, cwd=ROOT, capture_output=True, timeout=90)
            self.assertEqual(run.returncode, 0, (run.stdout, run.stderr))
            summary = json.loads(run.stdout)
            self.assertEqual((summary['pages'], summary['skippedSmall'], summary['images']), (4, 2, 4))
            self.assertEqual((summary['pairs'], summary['matches']), (5, 2))
            result = json.loads((out/'report.json').read_text(encoding='utf-8'))
            panels = {item['id']: item for item in result['images']}
            self.assertEqual(panels['pdf-1']['bboxPt'], [25, 130, 125, 200])
            self.assertEqual(panels['pdf-6']['bboxPt'], [25, 45, 85, 125])
            for pair in result['matches']:
                self.assertEqual([panels[pair[k]]['page'] for k in ('a', 'b')], [1, 3])
                self.assertTrue(pair['reviewRequired'])
                self.assertEqual(pair['kind'], 'exact')
            report = (out/'report.html').read_text(encoding='utf-8')
            self.assertIn('screen &amp; inspect.pdf', report)
            self.assertIn('仅供人工复核', report)
            self.assertIn('Page 3', report)
            self.assertTrue((out/'matches.csv').exists())
            self.assertTrue((out/'evidence-001.png').exists())
            repeated = subprocess.run(cmd, cwd=ROOT, capture_output=True, timeout=30)
            self.assertNotEqual(repeated.returncode, 0)
            self.assertEqual(report, (out/'report.html').read_text(encoding='utf-8'))
            self.assertEqual(data, src.read_bytes())

    def test_no_comparison_or_damaged_input(self):
        with tempfile.TemporaryDirectory() as d:
            src = Path(d)/'local.pdf'
            src.write_bytes(_pdf())
            result = check_pdf(src, min_pixels=100)
            self.assertEqual(result['status'], 'not_comparable')
            self.assertEqual(result['pairCount'], 0)
            self.assertEqual(result['pdf']['skippedSmall'], 6)
            with self.assertRaises(ValueError):
                check_pdf(src, min_points=float('nan'))
            src.write_bytes(b'not a pdf')
            with self.assertRaises(ValueError):
                check_pdf(src)


if __name__ == '__main__':
    unittest.main()
