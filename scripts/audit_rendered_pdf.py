"""Review native PDF text geometry, effective type size and strokes offline."""
from __future__ import annotations

import argparse
import ctypes as ct
import json
import math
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


def overlap(a, b):
    """Ignore touching glyph boxes and minor kerning intersections."""
    w = min(a[2], b[2]) - max(a[0], b[0])
    h = min(a[3], b[3]) - max(a[1], b[1])
    smaller = min((x[2]-x[0]) * (x[3]-x[1]) for x in (a, b))
    return min(w, h) > .25 and smaller > 0 and w*h > smaller*.2


def text_findings(texts, page_bounds, min_pt):
    left, bottom, right, top = page_bounds
    for i, box, size in texts:
        if size is not None and size < min_pt-.005:
            yield dict(code="small-text", text_object=i, bounds_pt=list(box),
                       size_pt=round(size, 4), min_pt=min_pt)
        if (box[0] < left-.25 or box[1] < bottom-.25 or
                box[2] > right+.25 or box[3] > top+.25):
            yield dict(code="page-clipping", text_object=i, bounds_pt=list(box))
    # Sort by left edge to avoid comparing every label with every other one.
    ordered = sorted(texts, key=lambda t: t[1][0])
    comparisons = 0
    for k, (i, a, _) in enumerate(ordered):
        for pos in range(k+1, len(ordered)):
            j, b, _ = ordered[pos]
            if b[0] >= a[2]:
                break
            comparisons += 1
            if comparisons > 500000:
                raise OverflowError("text comparison budget")
            if overlap(a, b):
                yield dict(code="text-overlap", text_object=i, other_text_object=j,
                           bounds_pt=[min(a[0], b[0]), min(a[1], b[1]),
                                      max(a[2], b[2]), max(a[3], b[3])])


def mark_preview(page, image, issues):
    """Draw only on a separate raster copy. PDFium handles page crop and rotation."""
    from PIL import ImageDraw
    marked = image.convert("RGB")
    draw = ImageDraw.Draw(marked)

    def pixel(x, y):
        px, py = ct.c_int(), ct.c_int()
        if not raw.FPDF_PageToDevice(page, 0, 0, marked.width, marked.height, 0,
                                     x, y, px, py):
            raise ValueError("Could not map PDF coordinates")
        return px.value, py.value

    for issue in issues:
        x, y, u, v = issue["bounds_pt"]
        a, b = pixel(x, y)
        c, d = pixel(u, v)
        pad = 6 if issue["code"] == "small-text" else 2
        rect = (max(0, min(a, c)-pad), max(0, min(b, d)-pad),
                min(marked.width-1, max(a, c)+pad), min(marked.height-1, max(b, d)+pad))
        if rect[0] < rect[2] and rect[1] < rect[3]:
            draw.rectangle(rect, outline="#005bc4" if pad == 6 else "#ca301a", width=2)
    return marked


def inspect(page, number, preview=None, min_pt=5.):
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
                bounds = obj.get_bounds()
                if not all(math.isfinite(x) for x in bounds):
                    skipped += 1
                    continue
                # The second basis vector is the transformed type height.
                matrix, em = obj.get_matrix(), ct.c_float()
                size = None
                if raw.FPDFTextObj_GetFontSize(obj, em):
                    pts = em.value * math.hypot(matrix.c, matrix.d)
                    if math.isfinite(pts) and pts > 0:
                        size = pts
                if size is None:
                    skipped += 1
                texts.append((i, bounds, size))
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
    for i, bounds, _ in texts:
        for j, lines in paths:
            comparisons += len(lines)
            if comparisons > 2000000:
                break
            if any(intersects(line, bounds) for line in lines):
                issues.append(dict(code="text-stroke", text_object=i, path_object=j, bounds_pt=list(bounds)))
                if len(issues) >= 500:
                    break
        if comparisons > 2000000 or len(issues) >= 500:
            skipped += 1
            break
    try:
        for issue in text_findings(texts, page.get_bbox(), min_pt):
            if len(issues) >= 500:
                skipped += 1
                break
            issues.append(issue)
    except OverflowError:
        skipped += 1
    diagnostic = None
    if preview:
        target = preview / f"page-{number:03d}.png"
        size = max(page.get_size())
        if 0 < size <= 20000:
            bitmap = page.render(scale=min(3., 2400/size))
            try:
                image = bitmap.to_pil()
                with target.open('xb') as f:
                    image.save(f, format="PNG")
                if issues:
                    diagnostic = f"page-{number:03d}-review.png"
                    with (preview / diagnostic).open('xb') as f:
                        mark_preview(page, image, issues).save(f, format="PNG")
            finally:
                bitmap.close()
    return dict(page=number, native_text=len(texts), stroked_paths=len(paths),
                images=bitmaps, skipped=skipped, candidates=issues, diagnostic=diagnostic,
                coverage="unavailable" if not texts else "partial" if skipped or bitmaps else "native",
                result="review" if issues else "manual" if skipped or bitmaps or not texts else "no_candidate")


def audit(path, preview=None, min_pt=5.):
    if not math.isfinite(min_pt) or min_pt <= 0:
        raise ValueError("Minimum type size must be positive and finite")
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
                pages.append(inspect(page, n+1, preview, min_pt))
            finally:
                page.close()
        return dict(schema="figure-studio-pdf-review/1", pages=pages,
                    min_pt=min_pt, diagnostic_key="Red: geometry. Blue: type below threshold.",
                    limits="Candidates only, up to 500 per page. Check internal clipping, rotated labels, outlines, images, fonts and form objects visually. Bounds in default PDF units from bottom left. Verify custom UserUnit scaling manually.")
    finally:
        doc.close()


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("pdf", type=Path)
    args.add_argument("--preview", type=Path, help="New folder for local page renders")
    args.add_argument("--out", type=Path, help="New JSON report")
    args.add_argument("--min-pt", type=float, default=5., help="Effective font size review threshold (default 5 pt)")
    opts = args.parse_args()
    data = json.dumps(audit(opts.pdf, opts.preview, opts.min_pt), indent=2)
    if opts.out:
        with opts.out.open("x", encoding="utf-8") as output:
            output.write(data + "\n")
    else:
        print(data)
