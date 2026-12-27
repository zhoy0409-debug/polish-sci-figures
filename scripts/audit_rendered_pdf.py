"""Inspect native PDF labels and stroked paths offline. No OCR or changes."""
from __future__ import annotations

import argparse
import ctypes as ct
import json
from pathlib import Path

import pypdfium2 as pdf
import pypdfium2.raw as raw


def strokes(obj):
    """Flatten one bounded PDF path in page coordinates, respecting move-to."""
    mode, stroke = ct.c_int(), ct.c_int()
    if not raw.FPDFPath_GetDrawMode(obj, mode, stroke) or not stroke.value:
        return
    matrix = obj.get_matrix()
    n = raw.FPDFPath_CountSegments(obj)
    if not 0 <= n <= 5000:
        raise ValueError("path length")
    last = start = None
    controls = []
    for i in range(n):
        item = raw.FPDFPath_GetPathSegment(obj, i)
        x, y = ct.c_float(), ct.c_float()
        if not raw.FPDFPathSegment_GetPoint(item, x, y):
            raise ValueError("unreadable point")
        point = matrix.on_point(x.value, y.value)
        kind = raw.FPDFPathSegment_GetType(item)
        if kind == raw.FPDF_SEGMENT_MOVETO:
            last = start = point
            controls = []
        elif last and kind == raw.FPDF_SEGMENT_LINETO:
            yield last, point
            last = point
        elif last and kind == raw.FPDF_SEGMENT_BEZIERTO:
            controls.append(point)
            if len(controls) < 3:
                continue
            a, b, c, d = last, *controls
            for j in range(1, 33):
                t = j / 32
                u = 1 - t
                pt = tuple(u**3*a[k]+3*u*u*t*b[k]+3*u*t*t*c[k]+t**3*d[k] for k in (0, 1))
                yield last, pt
                last = pt
            controls = []
        else:
            raise ValueError("unknown segment")
        if start and raw.FPDFPathSegment_GetClose(item):
            yield last, start
            last = start


def intersects(line, rect):
    (x, y), (u, v) = line
    left, bottom, right, top = rect
    first, last = 0., 1.
    for pos, delta, low, high in [(x, u-x, left, right), (y, v-y, bottom, top)]:
        pad = (high-low)*.16
        low, high = low+pad, high-pad
        if abs(delta) < 1e-8:
            if not low < pos < high:
                return False
            continue
        limits = sorted(((low-pos)/delta, (high-pos)/delta))
        first, last = max(first, limits[0]), min(last, limits[1])
        if last <= first:
            return False
    return (last-first)*((u-x)**2+(v-y)**2)**.5 > .25


def inspect(page, number, preview=None):
    texts, paths, issues = [], [], []
    skipped = bitmaps = segments = comparisons = 0
    for i, obj in enumerate(page.get_objects(max_depth=1)):
        if i >= 30000 or segments > 80000:
            skipped += 1
            break
        try:
            if obj.type == raw.FPDF_PAGEOBJ_TEXT:
                if raw.FPDFTextObj_GetTextRenderMode(obj) in (3, 7):
                    skipped += 1
                    continue
                texts.append((i, obj.get_bounds()))
            elif obj.type == raw.FPDF_PAGEOBJ_PATH:
                lines = list(strokes(obj))
                if lines:
                    paths.append((i, lines))
                    segments += len(lines)
            elif obj.type == raw.FPDF_PAGEOBJ_IMAGE:
                bitmaps += 1
            else:
                skipped += 1
        except (ValueError, pdf.PdfiumError):
            skipped += 1
    for i, bounds in texts:
        for j, lines in paths:
            comparisons += len(lines)
            if comparisons > 2000000:
                break
            if any(intersects(line, bounds) for line in lines):
                issues.append(dict(text_object=i, path_object=j, bounds_pt=list(bounds)))
        if comparisons > 2000000 or len(issues) > 500:
            skipped += 1
            break
    if preview:
        target = preview / f"page-{number:03d}.png"
        size = max(page.get_size())
        if 0 < size <= 20000:
            bitmap = page.render(scale=min(3., 2400/size))
            try:
                with target.open('xb') as f:
                    bitmap.to_pil().save(f, format="PNG")
            finally:
                bitmap.close()
    return dict(page=number, native_text=len(texts), stroked_paths=len(paths),
                images=bitmaps, skipped=skipped, candidates=issues,
                coverage="unavailable" if not texts else "partial" if skipped or bitmaps else "native",
                result="review" if issues else "manual" if skipped or bitmaps or not texts else "no_candidate")


def audit(path, preview=None):
    if path.stat().st_size > 64000000:
        raise ValueError("Inspect smaller files (64 MB maximum)")
    doc = pdf.PdfDocument(path)
    try:
        if not 1 <= len(doc) <= 60:
            raise ValueError("Inspect 1–60 pages per file")
        if preview:
            preview.mkdir(parents=True, exist_ok=False)
        pages = []
        for n in range(len(doc)):
            page = doc[n]
            try:
                pages.append(inspect(page, n+1, preview))
            finally:
                page.close()
        return dict(schema="figure-studio-pdf-review/1", pages=pages,
                    limits="Candidates only. Check strokes, clipping, rotated labels, outlines, images, fonts and form objects visually. Coordinates in PDF points from bottom left.")
    finally:
        doc.close()


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("pdf", type=Path)
    args.add_argument("--preview", type=Path, help="New folder for local page renders")
    args.add_argument("--out", type=Path, help="New JSON report")
    opts = args.parse_args()
    data = json.dumps(audit(opts.pdf, opts.preview), indent=2)
    if opts.out:
        with opts.out.open("x", encoding="utf-8") as output:
            output.write(data + "\n")
    else:
        print(data)
